import { atom, getDefaultStore } from "jotai";
import { createEmptyScript } from "@/modules/ass/utils/ass";
import { loadProject, saveProject } from "@/modules/ass/utils/projectStorage";
import {
  loadStyleLibrary,
  saveStyleLibrary,
} from "@/modules/styles/utils/styleLibrary";
import type { AssScript } from "@/modules/ass/utils/types";
import {
  historyLimitAtom,
  newFileAssVersionAtom,
  newFileOriginalScriptAtom,
  newFilePlayResXAtom,
  newFilePlayResYAtom,
  newFileScaledBorderAndShadowAtom,
  newFileTitleAtom,
  newFileWrapStyleAtom,
  newFileYCbCrMatrixAtom,
} from "@/modules/settings/state/preferences";
import {
  commit,
  createHistory,
  redo,
  undo,
  type History,
} from "@/modules/subtitles/utils/history";

type ScriptUpdate = AssScript | ((script: AssScript) => AssScript);

/** The Script Info values that new scripts start with, from the Export settings. */
const newScriptDefaultsAtom = atom((get) => ({
  scriptType: get(newFileAssVersionAtom),
  playResX: get(newFilePlayResXAtom),
  playResY: get(newFilePlayResYAtom),
  title: get(newFileTitleAtom),
  originalScript: get(newFileOriginalScriptAtom),
  wrapStyle: get(newFileWrapStyleAtom),
  yCbCrMatrix: get(newFileYCbCrMatrixAtom),
  scaledBorderAndShadow: get(newFileScaledBorderAndShadowAtom),
}));

// The style library is the source of truth for styles, so it overrides the styles stored with the project.
const createInitialScript = (): AssScript => {
  const script =
    loadProject() ??
    createEmptyScript(getDefaultStore().get(newScriptDefaultsAtom));
  return { ...script, styles: loadStyleLibrary() ?? script.styles };
};

const initialScript = createInitialScript();
const historyAtom = atom<History<AssScript>>(createHistory(initialScript));

/** The script object last written by Save. Edits create new objects, so identity shows whether anything changed. */
const savedScriptAtom = atom<AssScript>(initialScript);

/** True when the present script differs from the last saved one. Undoing back to the saved state clears it. */
export const isDirtyAtom = atom(
  (get) => get(historyAtom).present !== get(savedScriptAtom),
);

/**
 * Saves the project to local storage. Pass the script that was written to a file so that edits made
 * during the write stay unsaved. Returns `false` when the save failed.
 */
export const saveProjectAtom = atom(null, (get, set, written?: AssScript) => {
  const script = written ?? get(historyAtom).present;
  if (!saveProject(script)) return false;
  set(savedScriptAtom, script);
  return true;
});

/** Keeps the saved style library in sync whenever the styles of the present script change. */
const persistStyles = (previous: AssScript, next: AssScript) => {
  if (previous.styles !== next.styles) saveStyleLibrary(next.styles);
};

/** Records an edit. Edits that share a non-null `coalesceKey` merge into one undo step. */
const commitScriptAtom = atom(
  null,
  (get, set, update: ScriptUpdate, coalesceKey: string | null = null) => {
    const history = get(historyAtom);
    const next =
      typeof update === "function" ? update(history.present) : update;
    persistStyles(history.present, next);
    set(historyAtom, commit(history, next, coalesceKey, get(historyLimitAtom)));
  },
);

/** The subtitle script shared by the File and Editor screens. Every write is undoable. */
export const scriptAtom = atom(
  (get) => get(historyAtom).present,
  (_get, set, update: ScriptUpdate) => set(commitScriptAtom, update, null),
);

/** Writes a script edit that merges with earlier edits sharing `coalesceKey`, such as one drag gesture. */
export const editScriptAtom = commitScriptAtom;

/** Replaces the whole script from an imported file. Imported styles do not overwrite the saved style library. */
export const importScriptAtom = atom(null, (get, set, script: AssScript) => {
  set(
    historyAtom,
    commit(get(historyAtom), script, null, get(historyLimitAtom)),
  );
});

/** Starts a blank script. The style library is kept, and the change can be undone. */
export const newScriptAtom = atom(null, (get, set) => {
  const { styles } = get(historyAtom).present;
  set(
    historyAtom,
    commit(
      get(historyAtom),
      { ...createEmptyScript(get(newScriptDefaultsAtom)), styles },
      null,
      get(historyLimitAtom),
    ),
  );
});

/** Drops the undo and redo steps. The present script and its saved state are unchanged. */
export const clearHistoryAtom = atom(null, (get, set) => {
  set(historyAtom, createHistory(get(historyAtom).present));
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
