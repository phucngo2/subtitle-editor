import { atom } from "jotai";

/**
 * Per-frame presentation times in milliseconds, sorted. Empty when the video is constant frame rate
 * or the list was not loaded. Cleared when a new video opens, since the times belong to one file.
 */
export const frameTimesAtom = atom<number[]>([]);
