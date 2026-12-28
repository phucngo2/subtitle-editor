import { runWithFengari } from "./fengariRuntime";
import type { FengariWorkerResponse } from "./fengari.worker";
import type { LuaRunRequest } from "../types/lua";

/** Minimal Worker surface the client uses, so tests can supply a fake. */
export type FengariWorkerLike = {
  onmessage: ((event: MessageEvent<FengariWorkerResponse>) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
  postMessage: (request: LuaRunRequest) => void;
  terminate: () => void;
};

export const TIMEOUT_MESSAGE = "Macro took too long and was stopped";

const createDefaultWorker = (): FengariWorkerLike =>
  new Worker(new URL("./fengari.worker.ts", import.meta.url), {
    type: "module",
  });

/**
 * Runs a macro in a worker. If it does not finish within `timeoutMs`, the worker
 * is terminated and the promise rejects, so a looping macro cannot freeze the UI.
 * Without Worker support it runs on the calling thread and has no time limit.
 */
export const runInFengariWorker = (
  request: LuaRunRequest,
  timeoutMs: number,
  createWorker: () => FengariWorkerLike = createDefaultWorker,
): Promise<string> => {
  if (typeof Worker === "undefined" && createWorker === createDefaultWorker) {
    return Promise.resolve(runWithFengari(request));
  }
  return new Promise((resolve, reject) => {
    const worker = createWorker();
    const finish = () => {
      clearTimeout(timer);
      worker.terminate();
    };
    const timer = setTimeout(() => {
      finish();
      reject(new Error(TIMEOUT_MESSAGE));
    }, timeoutMs);
    worker.onmessage = (event) => {
      finish();
      if ("error" in event.data) reject(new Error(event.data.error));
      else resolve(event.data.output);
    };
    worker.onerror = (event) => {
      finish();
      reject(new Error(event.message || "Macro worker failed"));
    };
    worker.postMessage(request);
  });
};
