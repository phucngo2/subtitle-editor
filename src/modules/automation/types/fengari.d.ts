declare module "fengari-web" {
  type LuaState = unknown;
  type LuaHook = (L: LuaState, ar: unknown) => void;
  type LuaFunction = (L: LuaState) => number;

  export const lua: {
    LUA_OK: number;
    LUA_MASKCOUNT: number;
    lua_sethook(L: LuaState, hook: LuaHook, mask: number, count: number): void;
    lua_register(L: LuaState, name: Uint8Array, fn: LuaFunction): void;
    lua_getglobal(L: LuaState, name: Uint8Array): number;
    lua_pushinteger(L: LuaState, n: number): void;
    lua_pcall(
      L: LuaState,
      nargs: number,
      nresults: number,
      msgh: number,
    ): number;
    lua_tojsstring(L: LuaState, index: number): string | undefined;
    lua_tointeger(L: LuaState, index: number): number;
    lua_pop(L: LuaState, n: number): void;
    lua_pushstring(L: LuaState, s: Uint8Array): void;
    lua_pushnil(L: LuaState): void;
  };

  export const lauxlib: {
    luaL_newstate(): LuaState;
    luaL_loadbuffer(
      L: LuaState,
      buffer: Uint8Array,
      size: number,
      name: string,
    ): number;
    luaL_error(L: LuaState, message: Uint8Array): number;
  };

  export const lualib: {
    luaL_openlibs(L: LuaState): void;
  };

  export function to_luastring(input: string): Uint8Array;
}
