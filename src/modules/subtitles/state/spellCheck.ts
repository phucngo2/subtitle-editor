import { atomWithStorage } from "jotai/utils";

/** Underlines misspelled words in the subtitle text box using the native spell checker. */
export const spellCheckAtom = atomWithStorage("editor.spellCheck", false);
