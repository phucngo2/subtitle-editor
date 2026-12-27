import { atom } from "jotai";
import type { KaraokeTiming } from "../utils/editor/karaoke";

/** The subtitle being timed syllable by syllable, or null when karaoke timing is off. */
export const karaokeTimingAtom = atom<KaraokeTiming | null>(null);
