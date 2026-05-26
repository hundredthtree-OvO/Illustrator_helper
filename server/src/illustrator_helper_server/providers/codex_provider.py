from __future__ import annotations

import json
import urllib.error
import urllib.request
from typing import Any

from illustrator_helper_server.config import ServerConfig
from illustrator_helper_server.models import PlannerRequest, PlannerResponse, ProposedAction, ShortcutResult
from illustrator_helper_server.providers.base import AiPlannerProvider
from illustrator_helper_server.router import build_local_response, decide_route


class CodexUnavailable(RuntimeError):
    pass


class CodexPlannerProvider(AiPlannerProvider):
    def __init__(self, config: ServerConfig) -> None:
        self._config = config

    def plan(self, request: PlannerRequest) -> PlannerResponse:
        local_response = build_local_response(request)
        if local_response is not None:
            return local_response

        self._assert_ready()
        decision = decide_route(request)
        prompt = self._build_prompt(request, decision)
        raw_text = self._run_codex(prompt, request)
        parsed = self._coerce_response(raw_text, decision)
        return PlannerResponse(
            route=parsed["route"],
            answer_style=parsed["answer_style"],
            needs_vision=parsed["needs_vision"],
            can_use_local_knowledge=parsed["can_use_local_knowledge"],
            shortcut_result=parsed["shortcut_result"],
            related_shortcuts=parsed["related_shortcuts"],
            steps=parsed["steps"],
            explanation_steps=parsed["explanation_steps"],
            proposed_action=parsed["proposed_action"],
            provider="codex",
            raw_text=raw_text,
        )

    def _assert_ready(self) -> None:
        if not self._config.codex_auth_path.exists():
            raise CodexUnavailable(f"Codex auth file not found: {self._config.codex_auth_path}")
        auth = self._load_auth()
        if not auth.get("access_token"):
            raise CodexUnavailable("Codex auth file does not contain an access token.")

    def _load_auth(self) -> dict[str, str]:
        data = json.loads(self._config.codex_auth_path.read_text(encoding="utf-8"))
        tokens = data.get("tokens") or {}
        return {"access_token": tokens.get("access_token", "")}

    def _build_prompt(self, request: PlannerRequest, decision) -> str:
        request_payload = request.model_dump(mode="json")
        screenshots = request_payload.get("screenshots") or []
        for screenshot in screenshots:
            if isinstance(screenshot, dict) and screenshot.get("data"):
                screenshot["data"] = "<attached-image>"

        payload = {
            "task": "Plan Adobe Illustrator help responses for a chat-first plugin.",
            "product_context": {
                "surface_model": "single chat entry with internal router",
                "primary_tools": ["general", "shortcut", "inspect", "edit", "diagram"],
                "output_priority": "short, direct, executable",
            },
            "router_decision": {
                "route": decision.route,
                "answer_style": decision.answer_style,
                "needs_vision": decision.needs_vision,
                "can_use_local_knowledge": decision.can_use_local_knowledge,
            },
            "instructions": [
                "Return JSON only.",
                "Write all user-facing text in Simplified Chinese.",
                "Keep answers concise and tool-like.",
                "For general how-to questions, answer the Illustrator task directly with concise steps.",
                "For shortcut questions, prefer direct shortcut output or shortcut-first steps.",
                "When request.tool_mode is shortcut, only answer with shortcut information or clearly say no exact shortcut was found.",
                "Do not invent unavailable shortcuts.",
                "Only propose safe whitelist actions.",
                "If the question is not a shortcut question, say so clearly instead of forcing a shortcut answer.",
                "Use uploaded images together with selection and document context when needed.",
                "If the request depends on a reference object but no reference mechanism exists yet, explain that clearly and do not fall back to resize_selection.",
                "If the request depends on matching another object and reference_metadata.is_set is false, do not propose an executable action.",
                "Differentiate bounding-box size matching from line-length matching. For straight lines, use match_reference_length instead of match_reference_size.",
                "For color matching against a reference object, use match_reference_color with match_mode fill, stroke, or both.",
                "For every executable edit action, always include the required params. Never omit align_mode, distribute_mode, or match_mode when the action needs them.",
            ],
            "allowed_actions": [
                "resize_selection",
                "move_selection",
                "align_selection",
                "align_to_reference",
                "distribute_selection",
                "match_reference_size",
                "match_reference_length",
                "match_reference_color",
                "fit_artboard_to_selection",
            ],
            "request": request_payload,
            "response_schema": {
                "route": "general|shortcut|inspect|edit|diagram",
                "answer_style": "general_help|direct_shortcut|shortcut_steps|diagnosis|action_confirmation|diagram_preview",
                "needs_vision": False,
                "can_use_local_knowledge": False,
                "shortcut_result": {
                    "command_name": "string|null",
                    "keys": "string|null",
                    "menu_path": "string|null",
                    "available": True,
                    "note": "string|null",
                },
                "related_shortcuts": [
                    {
                        "command_name": "string",
                        "keys": "string|null",
                        "menu_path": "string|null",
                        "available": True,
                        "note": "string|null",
                    }
                ],
                "steps": ["string"],
                "explanation_steps": ["string"],
                "proposed_action": {
                    "action_type": "align_selection|align_to_reference|distribute_selection|match_reference_size|match_reference_length|match_reference_color|fit_artboard_to_selection|resize_selection|move_selection",
                    "confirm_required": True,
                    "reason": "string",
                    "params": {},
                },
            },
        }
        return json.dumps(payload, ensure_ascii=False, indent=2)

    def _run_codex(self, prompt: str, request_data: PlannerRequest) -> str:
        auth = self._load_auth()
        content = [{"type": "input_text", "text": prompt}]
        for screenshot in request_data.screenshots:
            if screenshot.data and isinstance(screenshot.data, str):
                content.append(
                    {
                        "type": "input_image",
                        "image_url": screenshot.data,
                    }
                )

        payload = {
            "model": self._config.codex_model,
            "instructions": (
                "You are the Illustrator Helper planner. "
                "Return valid JSON only. "
                "Write user-facing text in Simplified Chinese. "
                "Keep shortcut answers concise."
            ),
            "store": False,
            "stream": True,
            "input": [
                {
                    "role": "user",
                    "content": content,
                }
            ],
        }
        api_request = urllib.request.Request(
            self._config.codex_api_url,
            data=json.dumps(payload).encode("utf-8"),
            headers={
                "Authorization": f"Bearer {auth['access_token']}",
                "Content-Type": "application/json",
                "Accept": "application/json",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(api_request, timeout=self._config.codex_timeout_seconds) as response:
                return self._consume_stream(response)
        except urllib.error.HTTPError as exc:
            detail = exc.read().decode("utf-8", errors="replace")[-1000:]
            raise CodexUnavailable(f"Codex Responses HTTP {exc.code}: {detail}") from exc
        except urllib.error.URLError as exc:
            raise CodexUnavailable(f"Codex Responses request failed: {exc.reason}") from exc

    def _consume_stream(self, response: Any) -> str:
        chunks: list[str] = []
        fallback: list[str] = []
        for raw_line in response:
            line = raw_line.decode("utf-8", errors="replace").strip()
            if not line.startswith("data:"):
                continue
            payload = line.removeprefix("data:").strip()
            if not payload or payload == "[DONE]":
                continue
            try:
                event = json.loads(payload)
            except json.JSONDecodeError:
                continue
            delta = event.get("delta")
            if isinstance(delta, str) and delta:
                chunks.append(delta)
            text = event.get("text")
            if isinstance(text, str) and text and not chunks:
                chunks.append(text)
            event_type = event.get("type", "")
            if event_type.endswith(".done") or event_type == "response.completed":
                response_payload = event.get("response") or event
                fallback_text = self._extract_output_text(response_payload)
                if fallback_text:
                    fallback.append(fallback_text)
        if chunks:
            return self._dedupe_stream_text("".join(chunks))
        if fallback:
            return "\n".join(fallback)
        raise CodexUnavailable("Codex streaming response did not contain text output.")

    def _extract_output_text(self, data: dict[str, Any]) -> str:
        if isinstance(data.get("output_text"), str):
            return data["output_text"]
        chunks: list[str] = []
        for item in data.get("output", []) or []:
            if not isinstance(item, dict):
                continue
            for content in item.get("content", []) or []:
                if not isinstance(content, dict):
                    continue
                text = content.get("text") or content.get("value")
                if isinstance(text, str):
                    chunks.append(text)
        return "\n".join(chunks)

    def _dedupe_stream_text(self, text: str) -> str:
        if len(text) % 2 == 0:
            half = len(text) // 2
            if text[:half] == text[half:]:
                return text[:half]
        return text

    def _coerce_response(self, raw_text: str, decision) -> dict[str, Any]:
        try:
            data = json.loads(raw_text)
        except json.JSONDecodeError:
            fallback_steps = [
                "模型已经返回文本，但当前内容没有被解析成合法 JSON。",
                "请继续收紧 Router 或输出 schema，再重新测试。",
            ]
            return {
                "route": decision.route,
                "answer_style": decision.answer_style,
                "needs_vision": decision.needs_vision,
                "can_use_local_knowledge": decision.can_use_local_knowledge,
                "shortcut_result": None,
                "related_shortcuts": [],
                "steps": fallback_steps,
                "explanation_steps": fallback_steps,
                "proposed_action": None,
            }

        explanation_steps = data.get("explanation_steps")
        if not isinstance(explanation_steps, list) or not all(isinstance(item, str) for item in explanation_steps):
            explanation_steps = []

        steps = data.get("steps")
        if not isinstance(steps, list) or not all(isinstance(item, str) for item in steps):
            steps = explanation_steps[:]

        shortcut_result = self._coerce_shortcut_result(data.get("shortcut_result"))
        related_shortcuts = self._coerce_related_shortcuts(data.get("related_shortcuts"))
        action = self._coerce_action(data.get("proposed_action"))

        if not explanation_steps:
            explanation_steps = self._build_explanation_from_fields(shortcut_result, steps, action)

        return {
            "route": str(data.get("route") or decision.route),
            "answer_style": str(data.get("answer_style") or decision.answer_style),
            "needs_vision": bool(data.get("needs_vision", decision.needs_vision)),
            "can_use_local_knowledge": bool(data.get("can_use_local_knowledge", decision.can_use_local_knowledge)),
            "shortcut_result": shortcut_result,
            "related_shortcuts": related_shortcuts,
            "steps": steps,
            "explanation_steps": explanation_steps,
            "proposed_action": action,
        }

    def _coerce_shortcut_result(self, value: Any) -> ShortcutResult | None:
        if not isinstance(value, dict):
            return None
        return ShortcutResult(
            command_name=str(value.get("command_name")) if value.get("command_name") is not None else None,
            keys=str(value.get("keys")) if value.get("keys") is not None else None,
            menu_path=str(value.get("menu_path")) if value.get("menu_path") is not None else None,
            available=bool(value.get("available", True)),
            note=str(value.get("note")) if value.get("note") is not None else None,
        )

    def _coerce_related_shortcuts(self, value: Any) -> list[ShortcutResult]:
        if not isinstance(value, list):
            return []
        results: list[ShortcutResult] = []
        for item in value:
            shortcut = self._coerce_shortcut_result(item)
            if shortcut is not None:
                results.append(shortcut)
        return results

    def _coerce_action(self, value: Any) -> ProposedAction | None:
        allowed_actions = {
            "resize_selection",
            "move_selection",
            "align_selection",
            "align_to_reference",
            "distribute_selection",
            "match_reference_size",
            "match_reference_length",
            "match_reference_color",
            "fit_artboard_to_selection",
        }
        if not isinstance(value, dict):
            return None
        action_type = str(value.get("action_type", "")).strip()
        if not action_type or action_type.lower() == "none" or action_type not in allowed_actions:
            return None
        params = value.get("params", {}) if isinstance(value.get("params"), dict) else {}
        if not self._has_required_action_params(action_type, params):
            return None
        return ProposedAction(
            action_type=action_type,
            confirm_required=bool(value.get("confirm_required", True)),
            reason=str(value.get("reason", "")),
            params=params,
        )

    def _has_required_action_params(self, action_type: str, params: dict[str, Any]) -> bool:
        align_modes = {"left", "right", "top", "bottom", "hcenter", "vcenter", "center"}
        distribute_modes = {"horizontal_gap", "vertical_gap"}
        size_modes = {"width", "height", "both"}
        color_modes = {"fill", "stroke", "both"}

        if action_type in {"align_selection", "align_to_reference"}:
            return str(params.get("align_mode", "")).strip() in align_modes
        if action_type == "distribute_selection":
            return str(params.get("distribute_mode", "")).strip() in distribute_modes
        if action_type == "match_reference_size":
            return str(params.get("match_mode", "")).strip() in size_modes
        if action_type == "match_reference_color":
            return str(params.get("match_mode", "")).strip() in color_modes
        return True

    def _build_explanation_from_fields(
        self,
        shortcut_result: ShortcutResult | None,
        steps: list[str],
        action: ProposedAction | None,
    ) -> list[str]:
        lines: list[str] = []
        if shortcut_result is not None:
            if shortcut_result.keys:
                lines.append(f"快捷键：{shortcut_result.keys}")
            if shortcut_result.command_name:
                lines.append(f"作用：{shortcut_result.command_name}")
            if shortcut_result.menu_path:
                lines.append(f"菜单路径：{shortcut_result.menu_path}")
            if shortcut_result.note:
                lines.append(f"补充说明：{shortcut_result.note}")
        lines.extend(steps)
        if action is not None and action.reason:
            lines.append(f"建议动作：{action.reason}")
        return lines or ["模型返回为空，请继续检查 Router 和结构化输出。"]
