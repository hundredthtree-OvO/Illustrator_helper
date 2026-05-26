from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


class ScreenshotInput(BaseModel):
    type: str = Field(default="uploaded")
    name: str | None = None
    mime_type: str | None = None
    data: str | None = None


class SelectionItem(BaseModel):
    id: str | None = None
    typename: str | None = None
    geometric_bounds: list[float] | None = None
    visible_bounds: list[float] | None = None
    layer_name: str | None = None


class SelectionMetadata(BaseModel):
    has_selection: bool = False
    items: list[SelectionItem] = Field(default_factory=list)


class ArtboardInfo(BaseModel):
    index: int
    rect: list[float]


class DocumentMetadata(BaseModel):
    document_name: str | None = None
    active_artboard_index: int | None = None
    artboards: list[ArtboardInfo] = Field(default_factory=list)


class ReferenceMetadata(BaseModel):
    is_set: bool = False
    typename: str | None = None
    layer_name: str | None = None
    width: float | None = None
    height: float | None = None
    is_straight_line: bool = False
    line_length: float | None = None
    filled: bool | None = None
    stroked: bool | None = None
    fill_color: dict[str, Any] | None = None
    stroke_color: dict[str, Any] | None = None
    stroke_width: float | None = None
    source_document_name: str | None = None


class PlannerRequest(BaseModel):
    user_prompt: str
    tool_mode: str | None = None
    screenshots: list[ScreenshotInput] = Field(default_factory=list)
    selection_metadata: SelectionMetadata | None = None
    document_metadata: DocumentMetadata | None = None
    reference_metadata: ReferenceMetadata | None = None


class ProposedAction(BaseModel):
    action_type: str
    confirm_required: bool = True
    reason: str
    params: dict[str, Any] = Field(default_factory=dict)


class ShortcutResult(BaseModel):
    command_name: str | None = None
    keys: str | None = None
    menu_path: str | None = None
    available: bool = True
    note: str | None = None


class PlannerResponse(BaseModel):
    route: str = "shortcut"
    answer_style: str = "shortcut_steps"
    needs_vision: bool = False
    can_use_local_knowledge: bool = False
    shortcut_result: ShortcutResult | None = None
    related_shortcuts: list[ShortcutResult] = Field(default_factory=list)
    steps: list[str] = Field(default_factory=list)
    explanation_steps: list[str]
    proposed_action: ProposedAction | None = None
    provider: str
    raw_text: str | None = None


class FormulaRenderRequest(BaseModel):
    latex: str
    style: str = "paper_serif"
    font_size: float = 24.0
    padding_px: int = 12


class FormulaRenderResponse(BaseModel):
    latex: str
    style: str = "paper_serif"
    svg: str
    preview_data_url: str
    width_pt: float | None = None
    height_pt: float | None = None
    renderer: str = "matplotlib_mathtext_svg"
