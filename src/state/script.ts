import { atom } from "jotai";
import { createEmptyScript } from "../utils/ass/ass";
import { loadStyleLibrary, saveStyleLibrary } from "../utils/ass/styleLibrary";
import type { AssScript } from "../utils/ass/types";
import { commit, createHistory, redo, undo, type History } from "../utils/editor/history";

type ScriptUpdate = AssScript | ((script: AssScript) => AssScript);

const createInitialScript = (): AssScript => {
  const script = createEmptyScript();
  return { ...script, styles: loadStyleLibrary() ?? script.styles };
};

const historyAtom = atom<History<AssScript>>(createHistory(createInitialScript()));

/** Keeps the saved style library in sync whenever the styles of the present script change. */
const persistStyles = (previous: AssScript, next: AssScript) => {
  if (previous.styles !== next.styles) saveStyleLibrary(next.styles);
};

/** Records an edit. Edits that share a non-null `coalesceKey` merge into one undo step. */
const commitScriptAtom = atom(null, (get, set, update: ScriptUpdate, coalesceKey: string | null = null) => {
  const history = get(historyAtom);
  const next = typeof update === "function" ? update(history.present) : update;
  persistStyles(history.present, next);
  set(historyAtom, commit(history, next, coalesceKey));
});

/** The subtitle script shared by the File and Editor screens. Every write is undoable. */
export const scriptAtom = atom(
  (get) => get(historyAtom).present,
  (_get, set, update: ScriptUpdate) => set(commitScriptAtom, update, null),
);

/** Writes a script edit that merges with earlier edits sharing `coalesceKey`, such as one drag gesture. */
export const editScriptAtom = commitScriptAtom;

/** Replaces the whole script from an imported file. Imported styles do not overwrite the saved style library. */
export const importScriptAtom = atom(null, (get, set, script: AssScript) => {
  set(historyAtom, commit(get(historyAtom), script, null));
});

export const canUndoAtom = atom((get) => get(historyAtom).past.length > 0);
export const canRedoAtom = atom((get) => get(historyAtom).future.length > 0);
export const undoAtom = atom(null, (get, set) => {
  const history = get(historyAtom);
  const next = undo(history);
  persistStyles(history.present, next.present);
  set(historyAtom, next);
});
export const redoAtom = atom(null, (get, set) => {
  const history = get(historyAtom);
  const next = redo(history);
  persistStyles(history.present, next.present);
  set(historyAtom, next);
});
