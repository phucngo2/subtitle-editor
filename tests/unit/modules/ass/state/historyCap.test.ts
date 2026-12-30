import { createStore } from "jotai";
import { describe, expect, it } from "vitest";
import {
  canRedoAtom,
  canUndoAtom,
  clearHistoryAtom,
  isDirtyAtom,
  redoAtom,
  scriptAtom,
  undoAtom,
} from "@/modules/ass/state/script";
import { historyLimitAtom } from "@/modules/settings/state/preferences";
import {
  commit,
  createHistory,
  HISTORY_LIMIT,
  redo,
  undo,
} from "@/modules/subtitles/utils/history";

const countUndos = (store: ReturnType<typeof createStore>) => {
  let steps = 0;
  while (store.get(canUndoAtom)) {
    store.set(undoAtom);
    steps += 1;
  }
  return steps;
};

const fill = (count: number, limit: number) => {
  let history = createHistory(0);
  for (let i = 1; i <= count; i += 1) history = commit(history, i, null, limit);
  return history;
};

describe("history cap", () => {
  it("keeps only the newest `limit` past states and drops the oldest", () => {
    const history = fill(10, 3);
    expect(history.past).toEqual([7, 8, 9]);
    expect(history.present).toBe(10);
  });

  it("default limit is HISTORY_LIMIT", () => {
    const history = fill(HISTORY_LIMIT + 25, HISTORY_LIMIT);
    expect(history.past).toHaveLength(HISTORY_LIMIT);
    expect(history.past[0]).toBe(25);
  });

  it("keyed edits that merge do not add past entries or exceed the cap", () => {
    let history = createHistory(0);
    history = commit(history, 1, null, 2);
    history = commit(history, 2, null, 2);
    history = commit(history, 3, null, 2);
    for (let i = 4; i <= 20; i += 1) history = commit(history, i, "drag", 2);
    expect(history.past.length).toBeLessThanOrEqual(2);
    expect(history.present).toBe(20);
  });

  it("undo and redo do nothing at the ends of the stack", () => {
    const empty = createHistory("a");
    expect(undo(empty)).toBe(empty);
    expect(redo(empty)).toBe(empty);
  });

  it("a new edit after undo discards the redo steps", () => {
    let history = fill(3, 10);
    history = undo(history);
    history = commit(history, 99, null, 10);
    expect(history.future).toEqual([]);
    expect(redo(history).present).toBe(99);
  });

  it("the store stops undo at the configured limit", () => {
    const store = createStore();
    store.set(historyLimitAtom, 4);
    for (let i = 1; i <= 10; i += 1) {
      store.set(scriptAtom, (script) => ({
        ...script,
        info: { ...script.info, Title: `v${i}` },
      }));
    }
    expect(countUndos(store)).toBe(4);
    expect(store.get(scriptAtom).info.Title).toBe("v6");
  });
});

describe("clearHistoryAtom", () => {
  it("empties undo and redo but keeps the current script", () => {
    const store = createStore();
    store.set(scriptAtom, (script) => ({
      ...script,
      info: { ...script.info, Title: "edited" },
    }));
    store.set(undoAtom);
    expect(store.get(canRedoAtom)).toBe(true);
    store.set(scriptAtom, (script) => ({
      ...script,
      info: { ...script.info, Title: "latest" },
    }));
    const present = store.get(scriptAtom);

    store.set(clearHistoryAtom);

    expect(store.get(canUndoAtom)).toBe(false);
    expect(store.get(canRedoAtom)).toBe(false);
    expect(store.get(scriptAtom)).toBe(present);
    store.set(undoAtom);
    store.set(redoAtom);
    expect(store.get(scriptAtom)).toBe(present);
  });

  it("does not change the dirty flag", () => {
    const store = createStore();
    store.set(scriptAtom, (script) => ({
      ...script,
      info: { ...script.info, Title: "unsaved" },
    }));
    const before = store.get(isDirtyAtom);

    store.set(clearHistoryAtom);

    expect(store.get(isDirtyAtom)).toBe(before);
  });
});
