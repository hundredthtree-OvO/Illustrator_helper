from __future__ import annotations

from illustrator_helper_server.models import PlannerRequest
from illustrator_helper_server.router import build_local_response, decide_route


def test_general_prompt_defaults_to_general_route() -> None:
    decision = decide_route(PlannerRequest(user_prompt="如何把两个矩形重叠部分的线去掉？"))
    assert decision.route == "general"
    assert decision.answer_style == "general_help"


def test_explicit_shortcut_question_uses_shortcut_route() -> None:
    decision = decide_route(PlannerRequest(user_prompt="矩形工具的快捷键是什么？"))
    assert decision.route == "shortcut"
    assert decision.answer_style == "direct_shortcut"


def test_forced_shortcut_mode_returns_shortcut_only_message_when_no_match() -> None:
    response = build_local_response(
        PlannerRequest(
            user_prompt="xyz only",
            tool_mode="shortcut",
        )
    )
    assert response is not None
    assert response.route == "shortcut"
    assert response.answer_style == "shortcut_steps"
    assert response.provider == "shortcut_library"
    assert response.proposed_action is None
    assert len(response.explanation_steps) >= 1
