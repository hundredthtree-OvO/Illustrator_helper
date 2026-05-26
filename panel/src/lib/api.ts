import type { PlannerResponse, SelectionMetadata, DocumentMetadata } from "../types";

export async function requestPlan(input: {
  userPrompt: string;
  selectionMetadata: SelectionMetadata | null;
  documentMetadata: DocumentMetadata | null;
}): Promise<PlannerResponse> {
  const response = await fetch("http://127.0.0.1:8000/api/plan", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      user_prompt: input.userPrompt,
      screenshots: [],
      selection_metadata: input.selectionMetadata,
      document_metadata: input.documentMetadata,
    }),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Planner request failed: ${response.status} ${detail}`);
  }

  return (await response.json()) as PlannerResponse;
}

