from __future__ import annotations

from illustrator_helper_server.models import PlannerRequest, ReferenceMetadata, SelectionItem, SelectionMetadata
from illustrator_helper_server.router import build_local_response


def test_reference_size_without_reference_returns_diagnosis() -> None:
    response = build_local_response(PlannerRequest(user_prompt="和参考对象一样宽"))
    assert response is not None
    assert response.answer_style == "diagnosis"
    assert response.proposed_action is None
    assert any("Set reference" in step for step in response.steps)


def test_reference_size_with_reference_returns_action() -> None:
    response = build_local_response(
        PlannerRequest(
            user_prompt="和参考对象一样宽",
            reference_metadata=ReferenceMetadata(is_set=True, width=100, height=80),
            selection_metadata=SelectionMetadata(has_selection=True),
        )
    )
    assert response is not None
    assert response.proposed_action is not None
    assert response.proposed_action.action_type == "match_reference_size"
    assert response.proposed_action.params["match_mode"] == "width"


def test_align_selection_returns_left_mode() -> None:
    response = build_local_response(
        PlannerRequest(
            user_prompt="左对齐",
            selection_metadata=SelectionMetadata(
                has_selection=True,
                items=[SelectionItem(id="a"), SelectionItem(id="b")],
            ),
        )
    )
    assert response is not None
    assert response.proposed_action is not None
    assert response.proposed_action.action_type == "align_selection"
    assert response.proposed_action.params["align_mode"] == "left"
