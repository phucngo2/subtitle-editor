import { invoke, isTauri } from "@tauri-apps/api/core";
import { isMobileUserAgent } from "@/modules/update/utils/update";
import { EMPTY_LUA_MEDIA, type LuaRunRequest } from "../types/lua";
import { runInFengariWorker } from "./fengariClient";

/** Stops a macro that runs too long. The Rust and Fengari runners both use this. */
export const MACRO_TIMEOUT_MS = 10_000;

/**
 * Desktop uses the Rust runner (mlua). Web and mobile use Fengari in a worker.
 * Mobile is included because the Rust runner is desktop-only.
 */
const usesRustRunner = () =>
  isTauri() && !isMobileUserAgent(navigator.userAgent);

/**
 * Runs a macro. `request.macroIndex` is zero-based, or null to list the macros it
 * defines. Returns the JSON result from the Lua prelude.
 */
export const runLuaMacro = async (request: LuaRunRequest): Promise<string> => {
  if (usesRustRunner()) {
    const { samples } = request.media;
    if (samples) {
      // Sent as a raw body so the PCM is not copied into JSON.
      await invoke("set_lua_samples", new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength));
    }
    return invoke<string>("run_lua_macro", {
      code: request.code,
      macroIndex: request.macroIndex,
      input: request.input,
      media: {
        peaks: request.media.peaks ? Array.from(request.media.peaks) : [],
        frameTimes: request.media.frameTimes,
        hasSamples: samples !== null,
      },
    });
  }
  return runInFengariWorker(request, MACRO_TIMEOUT_MS);
};

/** Lists the macros a source defines. Listing reads no lines or media. */
export const listLuaMacros = (code: string) =>
  runLuaMacro({
    code,
    macroIndex: null,
    input: "{}",
    media: EMPTY_LUA_MEDIA,
  });
