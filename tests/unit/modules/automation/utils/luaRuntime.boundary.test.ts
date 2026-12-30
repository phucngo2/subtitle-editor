import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { invoke, isTauri } from "@tauri-apps/api/core";
import {
  EMPTY_LUA_MEDIA,
  type LuaRunRequest,
} from "@/modules/automation/types/lua";
import {
  listLuaMacros,
  MACRO_TIMEOUT_MS,
  runLuaMacro,
} from "@/modules/automation/utils/luaRuntime";
import { runInFengariWorker } from "@/modules/automation/utils/fengariClient";

vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(),
  isTauri: vi.fn(),
}));
vi.mock("@/modules/automation/utils/fengariClient", () => ({
  runInFengariWorker: vi.fn(),
}));

const DESKTOP_UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)";
const IPHONE_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)";

const setUserAgent = (userAgent: string) =>
  Object.defineProperty(navigator, "userAgent", {
    value: userAgent,
    configurable: true,
  });

const request = (overrides: Partial<LuaRunRequest> = {}): LuaRunRequest => ({
  code: "return 1",
  macroIndex: 0,
  input: "{}",
  media: EMPTY_LUA_MEDIA,
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(isTauri).mockReturnValue(true);
  setUserAgent(DESKTOP_UA);
  vi.mocked(invoke).mockResolvedValue("{}");
  vi.mocked(runInFengariWorker).mockResolvedValue("{}");
});

afterEach(() => {
  setUserAgent(navigator.userAgent);
});

describe("runLuaMacro on the desktop", () => {
  it("sends PCM as the raw bytes of the typed array, respecting its offset", async () => {
    const backing = new Int16Array([111, 1, 2, 222]);
    const samples = backing.subarray(1, 3);

    await runLuaMacro(request({ media: { ...EMPTY_LUA_MEDIA, samples } }));

    expect(invoke).toHaveBeenNthCalledWith(
      1,
      "set_lua_samples",
      expect.any(Uint8Array),
    );
    const body = vi.mocked(invoke).mock.calls[0][1] as Uint8Array;
    expect(body.byteLength).toBe(4);
    expect(Array.from(new Int16Array(body.buffer, body.byteOffset, 2))).toEqual(
      [1, 2],
    );
  });

  it("sends the macro request without a PCM upload when no samples are decoded", async () => {
    await runLuaMacro(request());

    expect(invoke).toHaveBeenCalledTimes(1);
    expect(invoke).toHaveBeenCalledWith("run_lua_macro", {
      code: "return 1",
      macroIndex: 0,
      input: "{}",
      media: { peaks: [], frameTimes: [], hasSamples: false },
    });
  });

  it("converts peaks to a plain array and reports hasSamples when PCM was uploaded", async () => {
    await runLuaMacro(
      request({
        macroIndex: null,
        media: {
          peaks: new Float32Array([0.25, 0.5]),
          frameTimes: [0, 40],
          samples: new Int16Array([5]),
        },
      }),
    );

    expect(invoke).toHaveBeenLastCalledWith("run_lua_macro", {
      code: "return 1",
      macroIndex: null,
      input: "{}",
      media: {
        peaks: [0.25, 0.5],
        frameTimes: [0, 40],
        hasSamples: true,
      },
    });
  });

  it("returns the JSON result from the Rust runner", async () => {
    vi.mocked(invoke).mockResolvedValue('{"ok":true}');

    await expect(runLuaMacro(request())).resolves.toBe('{"ok":true}');
  });

  it("propagates a failed PCM upload without running the macro", async () => {
    vi.mocked(invoke).mockRejectedValueOnce(new Error("body too large"));

    await expect(
      runLuaMacro(
        request({ media: { ...EMPTY_LUA_MEDIA, samples: new Int16Array(4) } }),
      ),
    ).rejects.toThrow("body too large");
    expect(invoke).toHaveBeenCalledTimes(1);
  });

  it("propagates a macro runtime error from the Rust runner", async () => {
    vi.mocked(invoke).mockRejectedValueOnce(new Error("attempt to index nil"));

    await expect(runLuaMacro(request())).rejects.toThrow(
      "attempt to index nil",
    );
  });
});

describe("runLuaMacro without the desktop runner", () => {
  it("uses the Fengari worker on the web, with the shared timeout", async () => {
    vi.mocked(isTauri).mockReturnValue(false);
    const req = request();

    await runLuaMacro(req);

    expect(invoke).not.toHaveBeenCalled();
    expect(runInFengariWorker).toHaveBeenCalledWith(req, MACRO_TIMEOUT_MS);
  });

  it("uses Fengari on a mobile device even inside Tauri, and never uploads PCM", async () => {
    setUserAgent(IPHONE_UA);
    const req = request({
      media: { ...EMPTY_LUA_MEDIA, samples: new Int16Array(4) },
    });

    await runLuaMacro(req);

    expect(invoke).not.toHaveBeenCalled();
    expect(runInFengariWorker).toHaveBeenCalledWith(req, MACRO_TIMEOUT_MS);
  });

  it("propagates a Fengari worker failure to the caller", async () => {
    vi.mocked(isTauri).mockReturnValue(false);
    vi.mocked(runInFengariWorker).mockRejectedValue(
      new Error("Macro took too long and was stopped"),
    );

    await expect(runLuaMacro(request())).rejects.toThrow(
      "Macro took too long and was stopped",
    );
  });
});

describe("listLuaMacros", () => {
  it("lists macros with a null index and no media on the desktop", async () => {
    await listLuaMacros("return {}");

    expect(invoke).toHaveBeenCalledWith("run_lua_macro", {
      code: "return {}",
      macroIndex: null,
      input: "{}",
      media: { peaks: [], frameTimes: [], hasSamples: false },
    });
  });
});
