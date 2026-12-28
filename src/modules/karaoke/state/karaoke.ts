import { atom } from "jotai";
import { atomWithStorage } from "jotai/utils";

/** Shows the active line's karaoke syllables on the timeline and the karaoke strip below it. */
export const karaokeModeAtom = atomWithStorage("editor.karaokeMode", false);

/** Shows the Karaoke, Join and Split bar under the timeline. Hiding it also turns karaoke mode off. */
export const showKaraokeControlsAtom = atomWithStorage(
  "editor.showKaraokeControls",
  true,
);

/**
 * A tap-timing session: the line plays and each Mark ends the next syllable at the playhead, like
 * Aegisub's timing by ear. `endsMs` are relative to the line start. Null when no session runs.
 */
export type KaraokeTapSession = { lineId: string; endsMs: number[] };

export const karaokeTapAtom = atom<KaraokeTapSession | null>(null);
