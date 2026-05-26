from __future__ import annotations

from illustrator_helper_server.models import PlannerRequest, PlannerResponse
from illustrator_helper_server.providers.base import AiPlannerProvider
from illustrator_helper_server.router import build_local_response, decide_route


class StubPlannerProvider(AiPlannerProvider):
    def plan(self, request: PlannerRequest) -> PlannerResponse:
        local_response = build_local_response(request)
        if local_response is not None:
            return local_response

        decision = decide_route(request)
        prompt = request.user_prompt.strip()
        screenshot_count = len(request.screenshots)
        explanation = [
            "当前返回来自本地 stub provider，用于先验证 Router、Panel、Host 和 Server 的联调。",
            f"Router 判断的能力域是：{decision.route}。",
            f"当前回答风格是：{decision.answer_style}。",
            f"收到的用户问题是：{prompt}",
            f"当前请求中包含 {screenshot_count} 张图片输入。",
            "下一步建议继续用 CodexProvider 验证真实多模态回答。",
        ]

        return PlannerResponse(
            route=decision.route,
            answer_style=decision.answer_style,
            needs_vision=decision.needs_vision,
            can_use_local_knowledge=decision.can_use_local_knowledge,
            shortcut_result=None,
            related_shortcuts=[],
            steps=[],
            explanation_steps=explanation,
            proposed_action=None,
            provider="stub",
        )
