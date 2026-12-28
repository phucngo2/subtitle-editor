import { atom } from "jotai";
import { atomWithStorage } from "jotai/utils";

/** Keyframe times in milliseconds, sorted. Imported per session and not stored with the project. */
export const keyframesAtom = atom<number[]>([]);

/** Draws keyframe markers on the timeline. */
export const showKeyframesAtom = atomWithStorage("editor.showKeyframes", true);

/** Pulls dragged subtitle edges onto nearby keyframes. */
export const snapToKeyframesAtom = atomWithStorage(
  "editor.snapToKeyframes",
  true,
);
