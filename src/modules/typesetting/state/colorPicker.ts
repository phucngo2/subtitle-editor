import { atom } from "jotai";
import { atomWithStorage } from "jotai/utils";

export const MAX_RECENT_COLORS = 32;

/** True while the eyedropper waits for a click on the video frame. */
export const pickingColorAtom = atom(false);

/** Last color sampled from the video, as `#RRGGBB`. */
export const pickedColorAtom = atom<string | null>(null);

/** Colors the user copied, newest first, as `#RRGGBB`. */
export const recentColorsAtom = atomWithStorage<string[]>(
  "app.recentColors",
  [],
);
