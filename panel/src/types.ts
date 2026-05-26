export type SelectionItem = {
  id?: string;
  typename?: string;
  geometric_bounds?: number[];
  visible_bounds?: number[];
  layer_name?: string;
};

export type SelectionMetadata = {
  has_selection: boolean;
  items: SelectionItem[];
};

export type DocumentMetadata = {
  document_name?: string;
  active_artboard_index?: number;
  artboards: Array<{
    index: number;
    rect: number[];
  }>;
};

export type ProposedAction = {
  action_type: string;
  confirm_required: boolean;
  reason: string;
  params: Record<string, unknown>;
};

export type PlannerResponse = {
  explanation_steps: string[];
  proposed_action: ProposedAction | null;
  provider: string;
  raw_text?: string | null;
};

