import { atom } from "jotai";

/**
 * Decoded waveform of the open media, at the density the editor draws it.
 * Null until decoded, and cleared when a new file opens.
 */
export const waveformAtom = atom<{
  peaks: Float32Array;
  peaksPerSecond: number;
} | null>(null);
