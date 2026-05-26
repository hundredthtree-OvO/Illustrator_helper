import type {
  DocumentMetadata,
  FormulaRenderResponse,
  FormulaStyle,
  PlannerResponse,
  ReferenceMetadata,
  ScreenshotInput,
  SelectionMetadata,
} from "../types";

export async function requestPlan(input: {
  userPrompt: string;
  toolMode: string | null;
  screenshots: ScreenshotInput[];
  selectionMetadata: SelectionMetadata | null;
  documentMetadata: DocumentMetadata | null;
  referenceMetadata: ReferenceMetadata | null;
}): Promise<PlannerResponse> {
  const response = await fetch("http://127.0.0.1:8000/api/plan", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      user_prompt: input.userPrompt,
      tool_mode: input.toolMode,
      screenshots: input.screenshots,
      selection_metadata: input.selectionMetadata,
      document_metadata: input.documentMetadata,
      reference_metadata: input.referenceMetadata,
    }),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Planner request failed: ${response.status} ${detail}`);
  }

  return (await response.json()) as PlannerResponse;
}

export async function requestFormulaRender(input: {
  latex: string;
  style: FormulaStyle;
}): Promise<FormulaRenderResponse> {
  const response = await fetch("http://127.0.0.1:8000/api/formula/render", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(input),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Formula render failed: ${response.status} ${detail}`);
  }

  return (await response.json()) as FormulaRenderResponse;
}
