from __future__ import annotations

import json
from dataclasses import dataclass
from importlib.resources import files
from typing import Any, Iterable

from illustrator_helper_server.models import ShortcutResult


@dataclass(frozen=True)
class ShortcutKnowledgeEntry:
    command_name: str
    keys: str | None
    menu_path: str | None
    available: bool
    note: str | None
    aliases: tuple[str, ...]
    examples: tuple[str, ...] = ()
    intents: tuple[tuple[str, str], ...] = ()

    def to_result(self) -> ShortcutResult:
        return ShortcutResult(
            command_name=self.command_name,
            keys=self.keys,
            menu_path=self.menu_path,
            available=self.available,
            note=self.note,
        )


@dataclass(frozen=True)
class ShortcutRegistry:
    entries: tuple[ShortcutKnowledgeEntry, ...]
    entry_by_name: dict[str, ShortcutKnowledgeEntry]
    search_phrases: dict[str, tuple[str, ...]]
    action_tokens: tuple[tuple[str, str], ...]
    object_tokens: tuple[tuple[str, str], ...]
    intent_to_command: dict[tuple[str, str], str]


def normalize_text(value: str) -> str:
    return " ".join(value.lower().strip().split())


def _load_registry_payload() -> dict[str, Any]:
    resource = files("illustrator_helper_server").joinpath("shortcut_registry.json")
    with resource.open("r", encoding="utf-8") as handle:
        return json.load(handle)


def _normalize_token_mapping(mapping: dict[str, str]) -> tuple[tuple[str, str], ...]:
    pairs = []
    for token, canonical in mapping.items():
        normalized = normalize_text(token)
        if normalized:
            pairs.append((normalized, canonical))
    return tuple(sorted(pairs, key=lambda item: len(item[0]), reverse=True))


def _unique_normalized_phrases(*phrase_groups: Iterable[str]) -> tuple[str, ...]:
    phrases: list[str] = []
    seen: set[str] = set()
    for group in phrase_groups:
        for phrase in group:
            normalized = normalize_text(phrase)
            if not normalized or normalized in seen:
                continue
            seen.add(normalized)
            phrases.append(normalized)
    return tuple(sorted(phrases, key=len, reverse=True))


def _build_registry() -> ShortcutRegistry:
    payload = _load_registry_payload()
    lexicon = payload.get("lexicon", {})
    action_tokens = _normalize_token_mapping(lexicon.get("actions", {}))
    object_tokens = _normalize_token_mapping(lexicon.get("objects", {}))

    entries: list[ShortcutKnowledgeEntry] = []
    entry_by_name: dict[str, ShortcutKnowledgeEntry] = {}
    search_phrases: dict[str, tuple[str, ...]] = {}
    intent_to_command: dict[tuple[str, str], str] = {}

    for item in payload.get("commands", []):
        intents = tuple(
            (str(intent["action"]), str(intent["object"]))
            for intent in item.get("intents", [])
            if isinstance(intent, dict) and intent.get("action") and intent.get("object")
        )
        entry = ShortcutKnowledgeEntry(
            command_name=str(item["command_name"]),
            keys=item.get("keys"),
            menu_path=item.get("menu_path"),
            available=bool(item.get("available", True)),
            note=item.get("note"),
            aliases=tuple(str(alias) for alias in item.get("aliases", [])),
            examples=tuple(str(example) for example in item.get("examples", [])),
            intents=intents,
        )
        entries.append(entry)
        entry_by_name[entry.command_name] = entry
        search_phrases[entry.command_name] = _unique_normalized_phrases(
            (entry.command_name,),
            entry.aliases,
            entry.examples,
        )
        for intent in intents:
            intent_to_command[intent] = entry.command_name

    return ShortcutRegistry(
        entries=tuple(entries),
        entry_by_name=entry_by_name,
        search_phrases=search_phrases,
        action_tokens=action_tokens,
        object_tokens=object_tokens,
        intent_to_command=intent_to_command,
    )


_REGISTRY = _build_registry()
SHORTCUT_KNOWLEDGE: tuple[ShortcutKnowledgeEntry, ...] = _REGISTRY.entries


def _best_phrase_match(normalized_prompt: str) -> ShortcutKnowledgeEntry | None:
    best_entry: ShortcutKnowledgeEntry | None = None
    best_score = 0
    for entry in _REGISTRY.entries:
        score = 0
        for phrase in _REGISTRY.search_phrases[entry.command_name]:
            if phrase in normalized_prompt:
                score = max(score, len(phrase))
        if score > best_score:
            best_entry = entry
            best_score = score
    return best_entry


def _extract_semantic_token(
    normalized_prompt: str,
    token_pairs: tuple[tuple[str, str], ...],
) -> str | None:
    for token, canonical in token_pairs:
        if token in normalized_prompt:
            return canonical
    return None


def _resolve_semantic_command(normalized_prompt: str) -> str | None:
    action = _extract_semantic_token(normalized_prompt, _REGISTRY.action_tokens)
    obj = _extract_semantic_token(normalized_prompt, _REGISTRY.object_tokens)
    if action and obj:
        return _REGISTRY.intent_to_command.get((action, obj))
    return None


def resolve_canonical_command(prompt: str) -> str | None:
    normalized = normalize_text(prompt)
    direct_match = _best_phrase_match(normalized)
    if direct_match is not None:
        return direct_match.command_name
    return _resolve_semantic_command(normalized)


def find_shortcut_entry(prompt: str) -> ShortcutKnowledgeEntry | None:
    normalized = normalize_text(prompt)
    direct_match = _best_phrase_match(normalized)
    if direct_match is not None:
        return direct_match

    canonical = _resolve_semantic_command(normalized)
    if canonical is None:
        return None
    return _REGISTRY.entry_by_name.get(canonical)


def get_related_shortcuts(*command_names: str) -> list[ShortcutResult]:
    names = {name for name in command_names if name}
    results: list[ShortcutResult] = []
    for entry in _REGISTRY.entries:
        if entry.command_name in names:
            results.append(entry.to_result())
    return results
