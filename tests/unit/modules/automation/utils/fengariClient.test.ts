import { describe, expect, it, vi } from "vitest";
import type { FengariWorkerResponse } from "@/modules/automation/utils/fengari.worker";
import {
  runInFengariWorker,
  TIMEOUT_MESSAGE,
  type FengariWorkerLike,
} from "@/modules/automation/utils/fengariClient";
import type { LuaRunRequest } from "@/modules/automation/types/lua";

const REQUEST: LuaRunRequest = {
  code: "",
  macroIndex: null,
  input: "{}",
  media: { peaks: null, samples: null, frameTimes: [] },
};

/** A worker that never answers unless a test calls `reply`. */
const createFakeWorker = () => {
  const worker = {
    onmessage: null as FengariWorkerLike["onmessage"],
    onerror: null as FengariWorkerLike["onerror"],
    postMessage: vi.fn(),
    terminate: vi.fn(),
  };
  const reply = (data: FengariWorkerResponse) =>
    worker.onmessage?.({ data } as MessageEvent<FengariWorkerResponse>);
  return { worker, reply };
};

describe("runInFengariWorker", () => {
  it("resolves with the worker output and stops the worker", async () => {
    const { worker, reply } = createFakeWorker();

    const pending = runInFengariWorker(REQUEST, 1000, () => worker);
    reply({ output: '{"entries":[]}' });

    await expect(pending).resolves.toBe('{"entries":[]}');
    expect(worker.postMessage).toHaveBeenCalledWith(REQUEST);
    expect(worker.terminate).toHaveBeenCalledTimes(1);
  });

  it("rejects with the worker error message", async () => {
    const { worker, reply } = createFakeWorker();

    const pending = runInFengariWorker(REQUEST, 1000, () => worker);
    reply({ error: "attempt to call a nil value" });

    await expect(pending).rejects.toThrow("attempt to call a nil value");
  });

  it("terminates a macro that runs past the timeout and rejects", async () => {
    vi.useFakeTimers();
    try {
      const { worker } = createFakeWorker();

      const pending = runInFengariWorker(REQUEST, 10_000, () => worker);
      const assertion = expect(pending).rejects.toThrow(TIMEOUT_MESSAGE);
      await vi.advanceTimersByTimeAsync(10_000);

      await assertion;
      expect(worker.terminate).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
