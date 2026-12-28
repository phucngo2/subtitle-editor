import { runWithFengari } from "./fengariRuntime";
import type { LuaRunRequest } from "../types/lua";

export type FengariWorkerResponse = { output: string } | { error: string };

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<LuaRunRequest>) => void) | null;
  postMessage: (message: FengariWorkerResponse) => void;
};

// Runs off the main thread so a macro that loops cannot freeze the UI.
scope.onmessage = (event) => {
  try {
    scope.postMessage({ output: runWithFengari(event.data) });
  } catch (caught) {
    scope.postMessage({
      error: caught instanceof Error ? caught.message : String(caught),
    });
  }
};
