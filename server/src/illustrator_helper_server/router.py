from __future__ import annotations

from dataclasses import dataclass

from illustrator_helper_server.edit_rule_library import (
    looks_like_edit_request as prompt_looks_like_edit_request,
    resolve_edit_intent,
)
from illustrator_helper_server.models import PlannerRequest, PlannerResponse, ProposedAction
from illustrator_helper_server.shortcut_library import (
    ShortcutKnowledgeEntry,
    find_shortcut_entry,
    get_related_shortcuts,
    normalize_text,
    resolve_canonical_command,
)


@dataclass(frozen=True)
class RouteDecision:
    route: str
    answer_style: str
    needs_vision: bool
    can_use_local_knowledge: bool


SHORTCUT_HINT_TOKENS = ("快捷键", "shortcut", "热键", "键盘", "key")
DIAGRAM_HINT_TOKENS = ("svg", "结构图", "流程图", "diagram", "模型图")
INSPECT_HINT_TOKENS = ("为什么", "选不中", "无法", "不能", "没反应", "why", "cannot", "can't")


def decide_route(request: PlannerRequest) -> RouteDecision:
    prompt = normalize_text(request.user_prompt)
    has_images = bool(request.screenshots)
    forced_mode = normalize_text(request.tool_mode or "")

    if forced_mode == "shortcut":
        shortcut_entry = find_shortcut_entry(prompt)
        if shortcut_entry and prompt:
            return RouteDecision("shortcut", "direct_shortcut", False, True)
        return RouteDecision("shortcut", "shortcut_steps", has_images, True)

    if _contains_any(prompt, DIAGRAM_HINT_TOKENS):
        return RouteDecision("diagram", "diagram_preview", True, False)

    if _looks_like_edit_request(prompt):
        return RouteDecision("edit", "action_confirmation", False, False)

    if _contains_any(prompt, INSPECT_HINT_TOKENS):
        return RouteDecision("inspect", "diagnosis", has_images, False)

    shortcut_entry = find_shortcut_entry(prompt)
    if shortcut_entry and _contains_any(prompt, SHORTCUT_HINT_TOKENS):
        return RouteDecision("shortcut", "direct_shortcut", False, True)

    if _contains_any(prompt, SHORTCUT_HINT_TOKENS):
        return RouteDecision("shortcut", "shortcut_steps", has_images, True)

    return RouteDecision("general", "general_help", has_images, False)


def build_local_response(request: PlannerRequest) -> PlannerResponse | None:
    decision = decide_route(request)

    if decision.route == "shortcut":
        response = _build_direct_shortcut_response(request, decision)
        if response is not None:
            return response
        response = _build_shortcut_steps_response(request, decision)
        if response is not None:
            return response

    if decision.route == "inspect":
        response = _build_local_diagnosis_response(request, decision)
        if response is not None:
            return response

    if decision.route == "edit":
        response = _build_local_edit_response(request, decision)
        if response is not None:
            return response

    return None


def _build_shortcut_lines(entry: ShortcutKnowledgeEntry) -> list[str]:
    lines = [
        f"快捷键：{entry.keys or '无默认快捷键'}",
        f"作用：切换到{entry.command_name}。",
    ]
    if entry.menu_path:
        lines.append(f"菜单路径：{entry.menu_path}")
    if entry.note:
        lines.append(f"补充说明：{entry.note}")
    return lines


def _shortcut_response(
    decision: RouteDecision,
    entry: ShortcutKnowledgeEntry,
    *,
    answer_style: str | None = None,
    needs_vision: bool | None = None,
) -> PlannerResponse:
    return PlannerResponse(
        route=decision.route,
        answer_style=answer_style or decision.answer_style,
        needs_vision=decision.needs_vision if needs_vision is None else needs_vision,
        can_use_local_knowledge=True,
        shortcut_result=entry.to_result(),
        related_shortcuts=[],
        steps=[],
        explanation_steps=_build_shortcut_lines(entry),
        proposed_action=None,
        provider="shortcut_library",
    )


def _build_direct_shortcut_response(request: PlannerRequest, decision: RouteDecision) -> PlannerResponse | None:
    if decision.answer_style != "direct_shortcut":
        return None

    entry = find_shortcut_entry(request.user_prompt)
    if entry is None:
        return None

    return _shortcut_response(decision, entry)


def _build_shortcut_steps_response(request: PlannerRequest, decision: RouteDecision) -> PlannerResponse | None:
    forced_mode = normalize_text(request.tool_mode or "")
    if forced_mode == "shortcut":
        entry = find_shortcut_entry(request.user_prompt)
        if entry is not None:
            return _shortcut_response(
                decision,
                entry,
                answer_style="direct_shortcut",
                needs_vision=False,
            )
        return PlannerResponse(
            route=decision.route,
            answer_style="shortcut_steps",
            needs_vision=False,
            can_use_local_knowledge=True,
            shortcut_result=None,
            related_shortcuts=[],
            steps=[],
            explanation_steps=[
                "当前处于快捷键模式，但这个问题不像是在问一个现成的 Illustrator 快捷键。",
                "请改成更具体的命令问法，比如“矩形工具的快捷键是什么？”或“对齐面板的快捷键是什么？”。",
            ],
            proposed_action=None,
            provider="shortcut_library",
        )

    if decision.route != "shortcut":
        return None

    entry = find_shortcut_entry(request.user_prompt)
    if entry is not None:
        return _shortcut_response(
            decision,
            entry,
            answer_style="direct_shortcut",
            needs_vision=False,
        )

    canonical = resolve_canonical_command(request.user_prompt)
    if canonical is not None:
        entry = find_shortcut_entry(canonical)
        if entry is not None:
            return _shortcut_response(
                decision,
                entry,
                answer_style="direct_shortcut",
                needs_vision=False,
            )

    return PlannerResponse(
        route=decision.route,
        answer_style="shortcut_steps",
        needs_vision=decision.needs_vision,
        can_use_local_knowledge=True,
        shortcut_result=None,
        related_shortcuts=[],
        steps=[],
        explanation_steps=[
            "我没有在本地快捷键库里找到这个问题对应的现成快捷键。",
            "如果你想查具体命令，请把问题改成“某个工具或命令的快捷键是什么”。",
        ],
        proposed_action=None,
        provider="shortcut_library",
    )


def _build_local_diagnosis_response(request: PlannerRequest, decision: RouteDecision) -> PlannerResponse | None:
    prompt = normalize_text(request.user_prompt)
    if not _contains_any(prompt, ("选不中", "无法选择", "不能选", "can't select", "cannot select", "select this object", "select the object")):
        return None

    steps = [
        "先确认目标对象所在图层没有被锁定，也没有被隐藏。",
        "检查当前是不是选中了参考线、剪切蒙版内部，或者进入了隔离模式。",
        "如果画面元素很多，先按 V 切回选择工具，再到图层面板里确认目标对象状态。",
    ]
    return PlannerResponse(
        route=decision.route,
        answer_style=decision.answer_style,
        needs_vision=decision.needs_vision,
        can_use_local_knowledge=False,
        shortcut_result=None,
        related_shortcuts=get_related_shortcuts("选择工具"),
        steps=steps,
        explanation_steps=["这更像是选区或图层状态问题，不是单一快捷键问题。"] + steps,
        proposed_action=None,
        provider="local_router",
    )


def _build_local_edit_response(request: PlannerRequest, decision: RouteDecision) -> PlannerResponse | None:
    selection_count = _selection_count(request)
    reference = request.reference_metadata
    has_reference = bool(reference and reference.is_set)
    edit_match = resolve_edit_intent(request.user_prompt)
    if edit_match is None:
        return None

    if edit_match.intent == "match_reference_length":
        if not has_reference:
            return _diagnosis(
                "这个需求属于相对参考对象的长度匹配，不适合直接猜测并执行。",
                "请先选中参考直线，再点击 Set reference。",
                "设置好参考对象后，再选中目标直线并发送同样的问题，我就能执行同长度。",
            )
        if not reference.is_straight_line:
            return _diagnosis(
                "当前参考对象不是简单直线，所以我不能安全地执行“同长度”。",
                "目前这个动作只支持两端点的直线段，不支持复杂路径、曲线或普通外接框对象。",
            )
        if selection_count < 1:
            return _diagnosis(
                "参考直线已经设置好了，但当前还没有选中要修改的目标直线。",
                "请先选中一个或多个目标直线，再执行同长度。",
            )
        return _action_response(
            action_type="match_reference_length",
            reason="检测到你想让当前直线匹配参考直线的真实长度，这属于适合直接执行的确定性几何动作。",
            params={"target": "reference_object", "match_mode": edit_match.mode or "line_length"},
            steps=[
                "系统判断你现在想做的是相对参考直线的长度匹配，而不是普通外接框尺寸匹配。",
                "执行后会保持目标直线当前方向，只把它的真实长度改成和参考直线一致。",
                "这一步需要确认后才会执行。",
            ],
        )

    if edit_match.intent == "match_reference_size":
        if reference and reference.is_straight_line and edit_match.has_group("line_object_tokens"):
            return _diagnosis(
                "你这个问题更像是“同长度”，不是普通外接框的同尺寸。",
                "如果你想让目标直线和参考直线一样长，请直接说“和参考直线一样长”。",
            )
        if not has_reference:
            return _diagnosis(
                "这个需求属于相对参考对象的编辑，不适合直接猜测并执行。",
                "请先选中参考对象，再点击 Set reference。",
                "设置好参考对象后，再选中目标对象并发送同样的问题，我就能执行同宽、同高或同尺寸。",
            )
        if selection_count < 1:
            return _diagnosis(
                "参考对象已经设置好了，但当前还没有选中要修改的目标对象。",
                "请先选中一个或多个目标对象，再执行同宽、同高或同尺寸。",
            )
        return _action_response(
            action_type="match_reference_size",
            reason="检测到你想让当前选区匹配参考对象的外接框尺寸，这属于适合直接执行的确定性编辑动作。",
            params={"target": "reference_object", "match_mode": edit_match.mode or "both"},
            steps=[
                "系统判断你现在想做的是相对参考对象的外接框尺寸匹配，而不是普通缩放。",
                "当前参考对象已经设置好，执行后会让当前选区匹配参考对象的宽度、高度或整体外接框尺寸。",
                "这一步需要确认后才会执行。",
            ],
        )

    if edit_match.intent == "match_reference_color":
        if not has_reference:
            return _diagnosis(
                "这个需求属于相对参考对象的颜色匹配，不适合直接猜测并执行。",
                "请先选中参考对象，再点击 Set reference。",
                "设置好参考对象后，再选中目标对象并发送同样的问题，我就能执行同填充色、同描边色或同颜色。",
            )
        if selection_count < 1:
            return _diagnosis(
                "参考对象已经设置好了，但当前还没有选中要修改颜色的目标对象。",
                "请先选中一个或多个目标对象，再执行颜色匹配。",
            )
        if edit_match.mode == "fill" and reference and reference.filled is False:
            return _diagnosis(
                "当前参考对象没有可用的填充色，所以不能执行“同填充色”。",
                "请换一个带填充色的参考对象，或者改成匹配描边色。",
            )
        if edit_match.mode == "stroke" and reference and reference.stroked is False:
            return _diagnosis(
                "当前参考对象没有可用的描边色，所以不能执行“同描边色”。",
                "请换一个带描边色的参考对象，或者改成匹配填充色。",
            )
        return _action_response(
            action_type="match_reference_color",
            reason="检测到你想让当前选区匹配参考对象的颜色，这属于适合直接执行的确定性样式动作。",
            params={"target": "reference_object", "match_mode": edit_match.mode or "both"},
            steps=[
                "系统判断你现在想做的是相对参考对象的颜色匹配，而不是几何变换。",
                "执行后会按你的要求匹配参考对象的填充色、描边色，或同时匹配两者。",
                "这个动作需要确认后才会执行。",
            ],
        )

    if edit_match.intent == "align_to_reference":
        if not has_reference:
            return _diagnosis(
                "这个需求属于相对参考对象的对齐，不适合直接猜测并执行。",
                "请先选中参考对象，再点击 Set reference。",
                "设置好参考对象后，再选中目标对象并发送同样的问题，我就能执行相对参考对象的对齐。",
            )
        if selection_count < 1:
            return _diagnosis(
                "参考对象已经设置好了，但当前还没有选中要对齐的目标对象。",
                "请先选中一个或多个目标对象，再执行相对参考对象对齐。",
            )
        return _action_response(
            action_type="align_to_reference",
            reason="检测到你想让当前选区相对参考对象对齐，这属于适合直接执行的确定性编辑动作。",
            params={"target": "reference_object", "align_mode": edit_match.mode or "center"},
            steps=[
                "系统判断你现在想做的是相对参考对象对齐，而不是整组选区内部对齐。",
                "执行后会让当前选区按参考对象的边缘或中心进行对齐。",
                "这一步需要确认后才会执行。",
            ],
        )

    if edit_match.intent == "distribute_selection":
        if selection_count < 3:
            return _diagnosis(
                "等间距分布至少需要 3 个对象。",
                "请先选中 3 个或更多对象，再执行水平或垂直等间距分布。",
            )
        return _action_response(
            action_type="distribute_selection",
            reason="检测到你想让当前多选对象做等间距分布，这属于适合直接执行的确定性编辑动作。",
            params={"target": "selection_group", "distribute_mode": edit_match.mode or "horizontal_gap"},
            steps=[
                "系统判断你现在想做的是整组选区的等间距分布，而不是快捷键查询。",
                "这个动作会保持当前对象顺序，并按整体范围重新计算对象之间的间隔。",
                "确认后会按当前选区执行对应的分布方式。",
            ],
        )

    if edit_match.intent == "align_selection":
        if selection_count < 2:
            return _diagnosis(
                "整组对齐至少需要 2 个对象。",
                "请先选中 2 个或更多对象，再执行左对齐、右对齐、居中对齐等操作。",
            )
        return _action_response(
            action_type="align_selection",
            reason="检测到你想对当前多选对象做整组对齐，这属于适合直接执行的确定性编辑动作。",
            params={"target": "selection_group", "align_mode": edit_match.mode or "left"},
            steps=[
                "系统判断你现在想做的是整组选区对齐，而不是快捷键查询。",
                "这个动作会直接调整当前多选对象之间的位置关系。",
                "确认后会按当前选区执行对应的对齐方式。",
            ],
        )

    if edit_match.intent == "fit_artboard_to_selection":
        return _action_response(
            action_type="fit_artboard_to_selection",
            reason="检测到用户想自动调整画板大小，当前最安全的白名单动作是将画板适配到当前选区。",
            params={"target": "active_selection"},
            steps=[
                "系统判断你想处理的是画板范围，而不是单一快捷键问题。",
                "如果当前选区就是你想保留的内容，可以执行“适配画板到当前选区”。",
                "这一步需要确认后才会执行。",
            ],
        )

    return None


def _action_response(action_type: str, reason: str, params: dict[str, str], steps: list[str]) -> PlannerResponse:
    return PlannerResponse(
        route="edit",
        answer_style="action_confirmation",
        needs_vision=False,
        can_use_local_knowledge=False,
        shortcut_result=None,
        related_shortcuts=[],
        steps=steps,
        explanation_steps=steps,
        proposed_action=ProposedAction(
            action_type=action_type,
            confirm_required=True,
            reason=reason,
            params=params,
        ),
        provider="local_router",
    )


def _diagnosis(*steps: str) -> PlannerResponse:
    return PlannerResponse(
        route="edit",
        answer_style="diagnosis",
        needs_vision=False,
        can_use_local_knowledge=False,
        shortcut_result=None,
        related_shortcuts=[],
        steps=list(steps),
        explanation_steps=list(steps),
        proposed_action=None,
        provider="local_router",
    )


def _selection_count(request: PlannerRequest) -> int:
    selection = request.selection_metadata
    if selection is None:
        return 0
    if selection.items:
        return len(selection.items)
    return 1 if selection.has_selection else 0


def _looks_like_edit_request(prompt: str) -> bool:
    return prompt_looks_like_edit_request(prompt)


def _contains_any(prompt: str, tokens: tuple[str, ...]) -> bool:
    return any(token in prompt for token in tokens)
