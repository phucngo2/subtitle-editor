import { atom } from "jotai";
import { createEmptyScript } from "../utils/ass/ass";
import type { AssScript } from "../utils/ass/types";
import { commit, createHistory, redo, undo, type History } from "../utils/editor/history";

type ScriptUpdate = AssScript | ((script: AssScript) => AssScript);

const historyAtom = atom<History<AssScript>>(createHistory(createEmptyScript()));

/** Records an edit. Edits that share a non-null `coalesceKey` merge into one undo step. */
const commitScriptAtom = atom(null, (get, set, update: ScriptUpdate, coalesceKey: string | null = null) => {
  const history = get(historyAtom);
  const next = typeof update === "function" ? update(history.present) : update;
  set(historyAtom, commit(history, next, coalesceKey));
});

/** The subtitle script shared by the File and Editor screens. Every write is undoable. */
export const scriptAtom = atom(
  (get) => get(historyAtom).present,
  (_get, set, update: ScriptUpdate) => set(commitScriptAtom, update, null),
);

/** Writes a script edit that merges with earlier edits sharing `coalesceKey`, such as one drag gesture. */
export const editScriptAtom = commitScriptAtom;

export const canUndoAtom = atom((get) => get(historyAtom).past.length > 0);
export const canRedoAtom = atom((get) => get(historyAtom).future.length > 0);
export const undoAtom = atom(null, (get, set) => set(historyAtom, undo(get(historyAtom))));
export const redoAtom = atom(null, (get, set) => set(historyAtom, redo(get(historyAtom))));
