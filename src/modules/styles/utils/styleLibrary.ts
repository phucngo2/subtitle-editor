import type { AssStyle } from "@/modules/ass/utils/types";

export const STYLE_LIBRARY_KEY = "subtitle-editor.styles";

type KeyValueStorage = Pick<Storage, "getItem" | "setItem">;

const isStyle = (value: unknown): value is AssStyle => {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    typeof (value as AssStyle).Name === "string"
  );
};

/** Returns the saved style list, or `null` when nothing valid is stored. */
export const loadStyleLibrary = (
  storage: KeyValueStorage | undefined = globalThis.localStorage,
): AssStyle[] | null => {
  try {
    const raw = storage?.getItem(STYLE_LIBRARY_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0 || !parsed.every(isStyle))
      return null;
    return parsed;
  } catch {
    return null;
  }
};

/** Saves the style list so it can be restored when the app next opens. */
export const saveStyleLibrary = (
  styles: AssStyle[],
  storage: KeyValueStorage | undefined = globalThis.localStorage,
): void => {
  try {
    storage?.setItem(STYLE_LIBRARY_KEY, JSON.stringify(styles));
  } catch {
    // Storage can be full or unavailable (e.g. private mode); styles still work for this session.
  }
};
