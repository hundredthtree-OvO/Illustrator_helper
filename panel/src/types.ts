export type SelectionItem = {
  id?: string;
  typename?: string;
  geometric_bounds?: number[];
  visible_bounds?: number[];
  layer_name?: string;
};

export type ScreenshotInput = {
  type: string;
  name?: string | null;
  mime_type?: string | null;
  data?: string | null;
};

export type SelectionMetadata = {
  has_selection: boolean;
  items: SelectionItem[];
};

export type DocumentMetadata = {
  document_name?: string | null;
  active_artboard_index?: number | null;
  artboards: Array<{
    index: number;
    rect: number[];
  }>;
};

export type ReferenceMetadata = {
  is_set: boolean;
  typename?: string | null;
  layer_name?: string | null;
  width?: number | null;
  height?: number | null;
  is_straight_line?: boolean;
  line_length?: number | null;
  filled?: boolean | null;
  stroked?: boolean | null;
  fill_color?: Record<string, unknown> | null;
  stroke_color?: Record<string, unknown> | null;
  stroke_width?: number | null;
  source_document_name?: string | null;
};

export type ProposedAction = {
  action_type: string;
  confirm_required: boolean;
  reason: string;
  params: Record<string, unknown>;
};

export type PlannerResponse = {
  route: string;
  answer_style: string;
  explanation_steps: string[];
  proposed_action: ProposedAction | null;
  provider: string;
  raw_text?: string | null;
};

export type FormulaStyle = "paper_serif" | "sans" | "compact";

export type FormulaRenderResponse = {
  latex: string;
  style: FormulaStyle;
  svg: string;
  preview_data_url: string;
  width_pt?: number | null;
  height_pt?: number | null;
  renderer: string;
};

export type HostActionResult = {
  success?: boolean;
  [key: string]: unknown;
};
