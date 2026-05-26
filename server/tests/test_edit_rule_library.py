from __future__ import annotations

from illustrator_helper_server.edit_rule_library import looks_like_edit_request, resolve_edit_intent


def test_resolve_reference_size_mode() -> None:
    match = resolve_edit_intent("和参考对象一样宽")
    assert match is not None
    assert match.intent == "match_reference_size"
    assert match.mode == "width"


def test_resolve_distribute_mode() -> None:
    match = resolve_edit_intent("把这些对象做水平等间距分布")
    assert match is not None
    assert match.intent == "distribute_selection"
    assert match.mode == "horizontal_gap"


def test_resolve_reference_align_center() -> None:
    match = resolve_edit_intent("和参考对象中心对齐")
    assert match is not None
    assert match.intent == "align_to_reference"
    assert match.mode == "center"


def test_broad_edit_hint_still_routes_to_edit() -> None:
    assert looks_like_edit_request("move the selection a bit")
