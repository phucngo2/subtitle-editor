import { afterEach, describe, expect, it, vi } from "vitest";
import type { FengariWorkerResponse } from "@/modules/automation/utils/fengari.worker";
import { runWithFengari } from "@/modules/automation/utils/fengariRuntime";
import {
  runInFengariWorker,
  type FengariWorkerLike,
} from "@/modules/automation/utils/fengariClient";
import { listLuaMacros } from "@/modules/automation/utils/luaRuntime";
import {
  EMPTY_LUA_MEDIA,
  type LuaRunRequest,
} from "@/modules/automation/types/lua";

const macroSource = (name: string) =>
  `aegisub.register_macro(${JSON.stringify(name)}, "", function(subs, sel) end)`;

const listingRequest = (name: string): LuaRunRequest => ({
  code: macroSource(name),
  macroIndex: null,
  input: "{}",
  media: EMPTY_LUA_MEDIA,
});

/**
 * Stand-in for the Worker constructor. It runs the real Fengari runner on each
 * request, but only delivers the reply when the test calls `flush`, so the
 * test controls the order in which workers finish.
 */
class ControlledWorker {
  static created = 0;
  static terminated = 0;
  static pending: ControlledWorker[] = [];
  onmessage: FengariWorkerLike["onmessage"] = null;
  onerror: FengariWorkerLike["onerror"] = null;
  request: LuaRunRequest | null = null;
  done = false;

  constructor() {
    ControlledWorker.created += 1;
  }

  postMessage(request: LuaRunRequest) {
    this.request = request;
    ControlledWorker.pending.push(this);
  }

  terminate() {
    this.done = true;
    ControlledWorker.terminated += 1;
  }

  deliver() {
    if (!this.request || this.done) return;
    const data: FengariWorkerResponse = {
      output: runWithFengari(this.request),
    };
    this.onmessage?.({ data } as MessageEvent<FengariWorkerResponse>);
  }

  static flushInOrder(order: number[]) {
    for (const index of order) ControlledWorker.pending[index]?.deliver();
  }
}

const reset = () => {
  ControlledWorker.created = 0;
  ControlledWorker.terminated = 0;
  ControlledWorker.pending = [];
};

describe("repeated automation invocations", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    reset();
  });

  it("routes each parallel listing to its own macro name", async () => {
    vi.stubGlobal("Worker", ControlledWorker);
    const names = ["Alpha", "Bravo", "Charlie"];

    const results = names.map((name) => listLuaMacros(macroSource(name)));
    // Deliver in reverse order to prove replies are matched to their own worker.
    ControlledWorker.flushInOrder([2, 1, 0]);

    const listed = await Promise.all(results);
    expect(listed.map((json) => JSON.parse(json).entries[0].name)).toEqual(
      names,
    );
  });

  it("gives each parallel run the request it was started with", async () => {
    vi.stubGlobal("Worker", ControlledWorker);
    const requests = [0, 1, 2, 3].map((i) => listingRequest(`Macro ${i}`));

    const pending = requests.map((request) =>
      runInFengariWorker(request, 5_000, () => new ControlledWorker()),
    );
    ControlledWorker.flushInOrder([3, 0, 2, 1]);

    const outputs = await Promise.all(pending);
    outputs.forEach((output, i) => {
      expect(JSON.parse(output).entries[0].name).toBe(`Macro ${i}`);
    });
  });

  it("keeps sequential runs independent and creates one worker per run", async () => {
    vi.stubGlobal("Worker", ControlledWorker);

    const names: string[] = [];
    for (let i = 0; i < 5; i += 1) {
      const pending = listLuaMacros(macroSource(`Run ${i}`));
      ControlledWorker.flushInOrder([ControlledWorker.pending.length - 1]);
      names.push(JSON.parse(await pending).entries[0].name);
    }

    expect(names).toEqual(["Run 0", "Run 1", "Run 2", "Run 3", "Run 4"]);
    expect(ControlledWorker.created).toBe(5);
    expect(ControlledWorker.terminated).toBe(5);
  });

  it("does not leak workers when some parallel runs time out", async () => {
    vi.useFakeTimers();
    try {
      vi.stubGlobal("Worker", ControlledWorker);
      const pending = [1, 2, 3].map((i) =>
        runInFengariWorker(
          listingRequest(`M${i}`),
          1_000,
          () => new ControlledWorker(),
        ),
      );
      // Only the second worker answers before the timeout.
      ControlledWorker.flushInOrder([1]);
      const settled = Promise.allSettled(pending);
      await vi.advanceTimersByTimeAsync(1_000);

      const results = await settled;
      expect(results.map((r) => r.status)).toEqual([
        "rejected",
        "fulfilled",
        "rejected",
      ]);
      expect(ControlledWorker.created).toBe(3);
      expect(ControlledWorker.terminated).toBe(3);
    } finally {
      vi.useRealTimers();
    }
  });
});
