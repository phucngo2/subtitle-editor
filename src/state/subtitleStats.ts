import { atomWithStorage } from "jotai/utils";

/** Shows the character count readout under the subtitle text. */
export const showCharacterCountAtom = atomWithStorage(
  "editor.showCharacterCount",
  true,
);

/** Shows the longest line length (LLL) readout under the subtitle text. */
export const showLongestLineAtom = atomWithStorage(
  "editor.showLongestLine",
  true,
);

/** Shows the reading speed (CPS) readout under the subtitle text. */
export const showCpsAtom = atomWithStorage("editor.showCps", true);

/** Shows the Layer, Actor, Effect and margin fields in the subtitle editor. */
export const showLineFieldsAtom = atomWithStorage(
  "editor.showLineFields",
  true,
);
