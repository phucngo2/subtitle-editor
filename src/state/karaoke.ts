import { atomWithStorage } from "jotai/utils";

/** Shows the active line's karaoke syllables on the timeline and the karaoke strip below it. */
export const karaokeModeAtom = atomWithStorage("editor.karaokeMode", false);

/** Shows the Karaoke, Join and Split bar under the timeline. Hiding it also turns karaoke mode off. */
export const showKaraokeControlsAtom = atomWithStorage(
  "editor.showKaraokeControls",
  true,
);
