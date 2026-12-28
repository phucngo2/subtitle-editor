import { createStore } from "jotai";
import { afterEach, describe, expect, it } from "vitest";
import { createEmptyScript } from "@/modules/ass/utils/ass";
import {
  canUndoAtom,
  importScriptAtom,
  newScriptAtom,
  scriptAtom,
  undoAtom,
} from "@/modules/ass/state/script";
import { historyLimitAtom } from "@/modules/settings/state/preferences";

afterEach(() => localStorage.removeItem("advanced.historyLimit"));

describe("script history limit", () => {
  it("limits history across edits, imports and new scripts", () => {
    const store = createStore();
    store.set(historyLimitAtom, 2);
    store.set(scriptAtom, (script) => ({
      ...script,
      info: { ...script.info, Title: "edited" },
    }));
    const imported = createEmptyScript();
    imported.info.Title = "imported";
    store.set(importScriptAtom, imported);
    store.set(newScriptAtom);
    store.set(undoAtom);
    expect(store.get(scriptAtom).info.Title).toBe("imported");
    store.set(undoAtom);
    expect(store.get(scriptAtom).info.Title).toBe("edited");
    expect(store.get(canUndoAtom)).toBe(false);
  });
});
