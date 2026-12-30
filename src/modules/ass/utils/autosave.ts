import { parseAss, serializeAss } from "./ass";
import type { AssScript } from "./types";

export const AUTOSAVE_KEY = "subtitle-editor.autosave";
type KeyValueStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export type AutosaveRecord = { savedAt: number; script: AssScript };

/** Stores the script as `.ass` text with the time it was saved. Returns `false` when storage is unavailable. */
export const writeAutosave = (
  script: AssScript,
  storage: KeyValueStorage | undefined = globalThis.localStorage,
  now = Date.now(),
): boolean => {
  try {
    if (!storage) return false;
    storage.setItem(
      AUTOSAVE_KEY,
      JSON.stringify({ savedAt: now, ass: serializeAss(script) }),
    );
    return true;
  } catch {
    return false;
  }
};

/** Returns the stored autosave, or `null` when there is none or it cannot be read. */
export const readAutosave = (
  storage: KeyValueStorage | undefined = globalThis.localStorage,
): AutosaveRecord | null => {
  try {
    const raw = storage?.getItem(AUTOSAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt?: unknown; ass?: unknown };
    if (typeof parsed?.ass !== "string" || typeof parsed.savedAt !== "number")
      return null;
    return { savedAt: parsed.savedAt, script: parseAss(parsed.ass) };
  } catch {
    return null;
  }
};

export const clearAutosave = (
  storage: KeyValueStorage | undefined = globalThis.localStorage,
) => {
  try {
    storage?.removeItem(AUTOSAVE_KEY);
  } catch {
    // Storage may be unavailable; there is nothing to clean up.
  }
};
