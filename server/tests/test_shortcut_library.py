from __future__ import annotations

from illustrator_helper_server.shortcut_library import find_shortcut_entry, resolve_canonical_command


def test_resolve_command_from_direct_phrase() -> None:
    assert resolve_canonical_command("打开对齐面板") == "对齐面板"


def test_resolve_command_from_semantic_slots() -> None:
    assert resolve_canonical_command("我想编辑一下画板") == "画板工具"


def test_find_shortcut_entry_for_natural_language_drawing_prompt() -> None:
    entry = find_shortcut_entry("帮我画个矩形")
    assert entry is not None
    assert entry.command_name == "矩形工具"


def test_find_shortcut_entry_for_zoom_prompt() -> None:
    entry = find_shortcut_entry("把页面放大一点")
    assert entry is not None
    assert entry.command_name == "放大视图"
