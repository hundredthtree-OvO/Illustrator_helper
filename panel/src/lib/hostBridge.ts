import type { SelectionMetadata } from "../types";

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

function parseHostResult<T>(raw: string): HostResult<T> {
  try {
    return JSON.parse(raw) as HostResult<T>;
  } catch {
    return { ok: false, error: `Unable to parse host result: ${raw}` };
  }
}

function evalHostScript<T>(script: string): Promise<HostResult<T>> {
  const CSInterface = window.CSInterface;
  if (!CSInterface) {
    return Promise.resolve({ ok: true, data: mockSelection as T });
  }

  const cs = new CSInterface();
  return new Promise((resolve) => {
    cs.evalScript(script, (result) => {
      resolve(parseHostResult<T>(result));
    });
  });
}

export async function inspectSelection(): Promise<SelectionMetadata> {
  const result = await evalHostScript<SelectionMetadata>("illustratorHelper.inspectSelectionJSON()");
  if (!result.ok || !result.data) {
    throw new Error(result.error || "Host inspectSelection failed.");
  }
  return result.data;
}

