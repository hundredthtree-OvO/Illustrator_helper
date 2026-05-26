from __future__ import annotations

import json
from dataclasses import dataclass
from importlib.resources import files
from typing import Any

from illustrator_helper_server.shortcut_library import normalize_text


@dataclass(frozen=True)
class EditIntentRule:
    intent: str
    mode: str | None
    all_of: tuple[str, ...]
    any_of: tuple[str, ...] = ()
    none_of: tuple[str, ...] = ()


@dataclass(frozen=True)
class EditIntentMatch:
    intent: str
    mode: str | None = None
    matched_groups: frozenset[str] = frozenset()

    def has_group(self, group_name: str) -> bool:
        return group_name in self.matched_groups


@dataclass(frozen=True)
class EditRuleRegistry:
    groups: dict[str, tuple[str, ...]]
    rules: tuple[EditIntentRule, ...]
    edit_hint_groups: tuple[str, ...]


def _load_registry_payload() -> dict[str, Any]:
    resource = files("illustrator_helper_server").joinpath("edit_rule_registry.json")
    with resource.open("r", encoding="utf-8") as handle:
        return json.load(handle)


def _build_registry() -> EditRuleRegistry:
    payload = _load_registry_payload()
    groups = {
        str(name): tuple(
            sorted(
                {normalize_text(phrase) for phrase in phrases if normalize_text(phrase)},
                key=len,
                reverse=True,
            )
        )
        for name, phrases in payload.get("groups", {}).items()
        if isinstance(phrases, list)
    }
    rules = tuple(
        EditIntentRule(
            intent=str(item["intent"]),
            mode=str(item["mode"]) if item.get("mode") is not None else None,
            all_of=tuple(str(group) for group in item.get("all_of", [])),
            any_of=tuple(str(group) for group in item.get("any_of", [])),
            none_of=tuple(str(group) for group in item.get("none_of", [])),
        )
        for item in payload.get("rules", [])
        if isinstance(item, dict) and item.get("intent")
    )
    return EditRuleRegistry(
        groups=groups,
        rules=rules,
        edit_hint_groups=tuple(str(group) for group in payload.get("edit_hint_groups", [])),
    )


_REGISTRY = _build_registry()


def _match_groups(normalized_prompt: str) -> frozenset[str]:
    matched: set[str] = set()
    for group_name, phrases in _REGISTRY.groups.items():
        if any(phrase in normalized_prompt for phrase in phrases):
            matched.add(group_name)
    return frozenset(matched)


def resolve_edit_intent(prompt: str) -> EditIntentMatch | None:
    normalized = normalize_text(prompt)
    matched_groups = _match_groups(normalized)
    for rule in _REGISTRY.rules:
        if any(group not in matched_groups for group in rule.all_of):
            continue
        if rule.any_of and not any(group in matched_groups for group in rule.any_of):
            continue
        if any(group in matched_groups for group in rule.none_of):
            continue
        return EditIntentMatch(
            intent=rule.intent,
            mode=rule.mode,
            matched_groups=matched_groups,
        )
    return None


def looks_like_edit_request(prompt: str) -> bool:
    normalized = normalize_text(prompt)
    matched_groups = _match_groups(normalized)
    if resolve_edit_intent(normalized) is not None:
        return True
    return any(group in matched_groups for group in _REGISTRY.edit_hint_groups)
