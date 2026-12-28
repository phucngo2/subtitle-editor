import { lauxlib, lua, lualib, to_luastring } from "fengari-web";
import prelude from "../../../../resources/lua/aegisub.lua?raw";
import type { LuaRunRequest } from "../types/lua";

/**
 * Runs a macro in Fengari (Lua 5.3 in JavaScript). Used on the web and on mobile.
 * It is synchronous and has no time limit of its own: callers run it in a worker
 * and terminate that worker when the macro runs too long.
 * `macroIndex` is zero-based, or null to list the macros in `code`.
 * The same prelude as the Rust runner is used, so both runtimes behave alike.
 */
export const runWithFengari = (request: LuaRunRequest): string => {
  const { code, macroIndex, input, media } = request;
  const L = lauxlib.luaL_newstate();
  lualib.luaL_openlibs(L);

  // An object, so TypeScript does not narrow the value to null after the closure.
  const result: { output: string | null } = { output: null };
  lua.lua_register(L, to_luastring("__host_input"), (state) => {
    lua.lua_pushstring(state, to_luastring(input));
    return 1;
  });
  lua.lua_register(L, to_luastring("__host_output"), (state) => {
    result.output = lua.lua_tojsstring(state, 1) ?? null;
    return 0;
  });
  lua.lua_register(L, to_luastring("__host_media"), (state) => {
    const kind = lua.lua_tojsstring(state, 1) ?? "";
    const from = lua.lua_tointeger(state, 2);
    const count = lua.lua_tointeger(state, 3);
    const values =
      kind === "peaks"
        ? media.peaks
        : kind === "frames"
          ? media.frameTimes
          : kind === "samples"
            ? media.samples
            : null;
    lua.lua_pushstring(state, to_luastring(sliceValues(values, from, count)));
    return 1;
  });

  load(L, prelude, "aegisub.lua");
  load(L, code, "macro.lua");
  call(L, "__load", 0);
  call(L, "__main", 1, () => {
    if (macroIndex === null) lua.lua_pushnil(L);
    else lua.lua_pushinteger(L, macroIndex + 1);
  });

  if (result.output === null) throw new Error("Macro did not return a result");
  return result.output;
};

/** Comma-separated values from `from` (zero-based), matching the Rust runner's slice. */
const sliceValues = (
  values: ArrayLike<number> | null,
  from: number,
  count: number,
): string => {
  if (!values) return "";
  const parts: string[] = [];
  const end = Math.min(values.length, from + count);
  for (let index = Math.max(0, from); index < end; index += 1) {
    parts.push(String(values[index]));
  }
  return parts.join(",");
};

const check = (L: unknown, status: number) => {
  if (status === lua.LUA_OK) return;
  const message = lua.lua_tojsstring(L, -1) ?? "Macro failed";
  lua.lua_pop(L, 1);
  throw new Error(message);
};

const load = (L: unknown, source: string, name: string) => {
  const bytes = to_luastring(source);
  check(L, lauxlib.luaL_loadbuffer(L, bytes, bytes.length, name));
  check(L, lua.lua_pcall(L, 0, 0, 0));
};

const call = (
  L: unknown,
  name: string,
  argCount: number,
  pushArgs?: () => void,
) => {
  lua.lua_getglobal(L, to_luastring(name));
  pushArgs?.();
  check(L, lua.lua_pcall(L, argCount, 0, 0));
};
