import type {
  DocumentMetadata,
  HostActionResult,
  ProposedAction,
  ReferenceMetadata,
  SelectionMetadata,
} from "../types";

declare global {
  interface Window {
    CSInterface?: new () => {
      evalScript: (script: string, callback?: (result: string) => void) => void;
    };
    __adobe_cep__?: unknown;
  }
}

type HostResult<T> = {
  ok: boolean;
  data?: T;
  error?: string;
};

const mockSelection: SelectionMetadata = {
  has_selection: true,
  items: [
    {
      id: "mock-item-1",
      typename: "PathItem",
      geometric_bounds: [120, 500, 420, 260],
      visible_bounds: [118, 504, 424, 256],
      layer_name: "Mock Layer",
    },
  ],
};

const mockDocument: DocumentMetadata = {
  document_name: "demo.ai",
  active_artboard_index: 0,
  artboards: [{ index: 0, rect: [0, 800, 1200, 0] }],
};

const emptyReference: ReferenceMetadata = {
  is_set: false,
  typename: null,
  layer_name: null,
  width: null,
  height: null,
  is_straight_line: false,
  line_length: null,
  filled: null,
  stroked: null,
  fill_color: null,
  stroke_color: null,
  stroke_width: null,
  source_document_name: null,
};

function parseHostResult<T>(raw: string): HostResult<T> {
  try {
    return JSON.parse(raw) as HostResult<T>;
  } catch {
    return { ok: false, error: `Unable to parse host result: ${raw}` };
  }
}

function mockHostResult<T>(script: string): HostResult<T> {
  if (script.includes("inspectSelectionJSON")) {
    return { ok: true, data: mockSelection as T };
  }
  if (script.includes("inspectDocumentJSON")) {
    return { ok: true, data: mockDocument as T };
  }
  if (script.includes("getReferenceJSON") || script.includes("clearReferenceJSON")) {
    return { ok: true, data: emptyReference as T };
  }
  if (script.includes("setReferenceFromSelectionJSON")) {
    return {
      ok: true,
      data: {
        ...emptyReference,
        is_set: true,
        typename: "PathItem",
        layer_name: "Mock Layer",
        width: 300,
        height: 240,
        filled: true,
        stroked: true,
      } as T,
    };
  }
  if (script.includes("placeFormulaSvgJSON")) {
    return { ok: true, data: { success: true } as T };
  }
  return { ok: true, data: { success: true } as T };
}

function evalHostScript<T>(script: string): Promise<HostResult<T>> {
  const CSInterface = window.CSInterface;
  if (!CSInterface) {
    return Promise.resolve(mockHostResult<T>(script));
  }

  const cs = new CSInterface();
  return new Promise((resolve) => {
    cs.evalScript(script, (result) => {
      resolve(parseHostResult<T>(result));
    });
  });
}

async function runHostScript<T>(script: string, fallbackMessage: string): Promise<T> {
  const result = await evalHostScript<T>(script);
  if (!result.ok || result.data === undefined) {
    throw new Error(result.error || fallbackMessage);
  }
  return result.data;
}

function escapeForEvalScript(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r?\n/g, "\\n");
}

export async function inspectSelection(): Promise<SelectionMetadata> {
  return runHostScript<SelectionMetadata>(
    "illustratorHelper.inspectSelectionJSON()",
    "Host inspectSelection failed.",
  );
}

export async function inspectDocument(): Promise<DocumentMetadata> {
  return runHostScript<DocumentMetadata>(
    "illustratorHelper.inspectDocumentJSON()",
    "Host inspectDocument failed.",
  );
}

export async function getReference(): Promise<ReferenceMetadata> {
  return runHostScript<ReferenceMetadata>(
    "illustratorHelper.getReferenceJSON()",
    "Host getReference failed.",
  );
}

export async function setReferenceFromSelection(): Promise<ReferenceMetadata> {
  return runHostScript<ReferenceMetadata>(
    "illustratorHelper.setReferenceFromSelectionJSON()",
    "Host setReference failed.",
  );
}

export async function clearReference(): Promise<ReferenceMetadata> {
  return runHostScript<ReferenceMetadata>(
    "illustratorHelper.clearReferenceJSON()",
    "Host clearReference failed.",
  );
}

export async function insertFormulaSvg(svg: string, nameHint: string): Promise<HostActionResult> {
  const script = `illustratorHelper.placeFormulaSvgJSON("${escapeForEvalScript(svg)}","${escapeForEvalScript(nameHint)}")`;
  return runHostScript<HostActionResult>(script, "Host formula insert failed.");
}

export async function executeProposedAction(action: ProposedAction): Promise<HostActionResult> {
  let script: string | null = null;

  if (action.action_type === "fit_artboard_to_selection") {
    script = "illustratorHelper.fitArtboardToSelectionJSON()";
  } else if (action.action_type === "resize_selection") {
    const scale = Number(action.params.scale_percent ?? action.params.scalePercent ?? 100);
    script = `illustratorHelper.resizeSelectionJSON(${scale})`;
  } else if (action.action_type === "align_selection") {
    script = `illustratorHelper.alignSelectionJSON("${String(action.params.align_mode ?? "left")}")`;
  } else if (action.action_type === "align_to_reference") {
    script = `illustratorHelper.alignSelectionToReferenceJSON("${String(action.params.align_mode ?? "center")}")`;
  } else if (action.action_type === "distribute_selection") {
    script = `illustratorHelper.distributeSelectionJSON("${String(action.params.distribute_mode ?? "horizontal_gap")}")`;
  } else if (action.action_type === "match_reference_size") {
    script = `illustratorHelper.matchSelectionToReferenceJSON("${String(action.params.match_mode ?? "both")}")`;
  } else if (action.action_type === "match_reference_length") {
    script = "illustratorHelper.matchSelectionLengthToReferenceJSON()";
  } else if (action.action_type === "match_reference_color") {
    script = `illustratorHelper.matchSelectionColorToReferenceJSON("${String(action.params.match_mode ?? "both")}")`;
  }

  if (!script) {
    throw new Error(`Unsupported action type: ${action.action_type}`);
  }

  return runHostScript<HostActionResult>(script, "Host action execution failed.");
}
