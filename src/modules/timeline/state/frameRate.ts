import { atomWithStorage } from "jotai/utils";

/** Frames per second used by frame stepping. Film-based .ass work usually uses 23.976. */
export const frameRateAtom = atomWithStorage("editor.frameRate", 23.976);
