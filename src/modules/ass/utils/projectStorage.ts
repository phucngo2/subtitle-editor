import { parseAss, serializeAss } from "./ass";
import type { AssScript } from "./types";

export const PROJECT_KEY = "subtitle-editor.project";

type KeyValueStorage = Pick<Storage, "getItem" | "setItem">;

/** Returns the saved project script, or `null` when nothing valid is stored. */
export const loadProject = (
  storage: KeyValueStorage | undefined = globalThis.localStorage,
): AssScript | null => {
  try {
    const raw = storage?.getItem(PROJECT_KEY);
    return raw ? parseAss(raw) : null;
  } catch {
    return null;
  }
};

/** Saves the project as `.ass` text. Returns `false` when the storage quota is exceeded or unavailable. */
export const saveProject = (
  script: AssScript,
  storage: KeyValueStorage | undefined = globalThis.localStorage,
): boolean => {
  try {
    storage?.setItem(PROJECT_KEY, serializeAss(script));
    return true;
  } catch {
    return false;
  }
};
