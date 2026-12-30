import { afterEach, describe, expect, it, vi } from "vitest";
import type { FengariWorkerResponse } from "@/modules/automation/utils/fengari.worker";
import {
  runInFengariWorker,
  TIMEOUT_MESSAGE,
  type FengariWorkerLike,
} from "@/modules/automation/utils/fengariClient";
import {
  runLuaMacro,
  MACRO_TIMEOUT_MS,
} from "@/modules/automation/utils/luaRuntime";
import {
  EMPTY_LUA_MEDIA,
  type LuaRunRequest,
} from "@/modules/automation/types/lua";

const REQUEST: LuaRunRequest = {
  code: "while true do end",
  macroIndex: 0,
  input: "{}",
  media: EMPTY_LUA_MEDIA,
};

/** A worker that never answers on its own, so the timeout is the only way out. */
const createHungWorker = () => {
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

/** Stand-in for the browser Worker constructor, used by luaRuntime's default path. */
class FakeWorker {
  static instances: FakeWorker[] = [];
  static terminated = 0;
  onmessage: FengariWorkerLike["onmessage"] = null;
  onerror: FengariWorkerLike["onerror"] = null;
  postMessage = vi.fn();
  terminate = vi.fn(() => {
    FakeWorker.terminated += 1;
  });

  constructor() {
    FakeWorker.instances.push(this);
  }
}

describe("fengari worker timeout", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    FakeWorker.instances = [];
    FakeWorker.terminated = 0;
  });

  it("terminates the hung worker and rejects with the timeout message", async () => {
    vi.useFakeTimers();
    const { worker } = createHungWorker();

    const pending = runInFengariWorker(REQUEST, 5_000, () => worker);
    const assertion = expect(pending).rejects.toThrow(TIMEOUT_MESSAGE);
    await vi.advanceTimersByTimeAsync(5_000);

    await assertion;
    expect(worker.terminate).toHaveBeenCalledTimes(1);
  });

  it("settles once when the worker answers after the timeout", async () => {
    vi.useFakeTimers();
    const { worker, reply } = createHungWorker();
    const onResolve = vi.fn();

    const pending = runInFengariWorker(REQUEST, 5_000, () => worker).then(
      onResolve,
      (error: Error) => error.message,
    );
    await vi.advanceTimersByTimeAsync(5_000);
    reply({ output: "late result" });

    await expect(pending).resolves.toBe(TIMEOUT_MESSAGE);
    expect(onResolve).not.toHaveBeenCalledWith("late result");
    expect(worker.terminate).toHaveBeenCalled();
  });

  it("uses a fresh worker for the run after a timeout", async () => {
    vi.useFakeTimers();
    const hung = createHungWorker();
    const healthy = createHungWorker();
    const createWorker = vi
      .fn<() => FengariWorkerLike>()
      .mockReturnValueOnce(hung.worker)
      .mockReturnValueOnce(healthy.worker);

    const first = runInFengariWorker(REQUEST, 5_000, createWorker);
    const firstAssertion = expect(first).rejects.toThrow(TIMEOUT_MESSAGE);
    await vi.advanceTimersByTimeAsync(5_000);
    await firstAssertion;

    const second = runInFengariWorker(REQUEST, 5_000, createWorker);
    healthy.reply({ output: '{"entries":[]}' });

    await expect(second).resolves.toBe('{"entries":[]}');
    expect(createWorker).toHaveBeenCalledTimes(2);
    expect(hung.worker.terminate).toHaveBeenCalledTimes(1);
    expect(healthy.worker.terminate).toHaveBeenCalledTimes(1);
  });

  it("rejects and terminates when the worker reports a runtime error", async () => {
    const { worker } = createHungWorker();

    const pending = runInFengariWorker(REQUEST, 5_000, () => worker);
    worker.onerror?.({ message: "" } as ErrorEvent);

    await expect(pending).rejects.toThrow("Macro worker failed");
    expect(worker.terminate).toHaveBeenCalledTimes(1);
  });

  it("runLuaMacro stops a hung default worker after the macro timeout", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("Worker", FakeWorker);

    const pending = runLuaMacro(REQUEST);
    const assertion = expect(pending).rejects.toThrow(TIMEOUT_MESSAGE);
    await vi.advanceTimersByTimeAsync(MACRO_TIMEOUT_MS);

    await assertion;
    expect(FakeWorker.instances).toHaveLength(1);
    expect(FakeWorker.terminated).toBe(1);
  });

  it("runLuaMacro runs a later macro in a new worker after a timeout", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("Worker", FakeWorker);

    const hung = runLuaMacro(REQUEST);
    const hungAssertion = expect(hung).rejects.toThrow(TIMEOUT_MESSAGE);
    await vi.advanceTimersByTimeAsync(MACRO_TIMEOUT_MS);
    await hungAssertion;

    const next = runLuaMacro({ ...REQUEST, code: "-- ok" });
    const [, nextWorker] = FakeWorker.instances;
    expect(nextWorker).toBeDefined();
    expect(nextWorker.postMessage).toHaveBeenCalledWith({
      ...REQUEST,
      code: "-- ok",
    });
    nextWorker.onmessage?.({
      data: { output: "{}" },
    } as MessageEvent<FengariWorkerResponse>);

    await expect(next).resolves.toBe("{}");
    expect(FakeWorker.instances).toHaveLength(2);
  });
});
