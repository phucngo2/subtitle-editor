import { atomWithStorage } from "jotai/utils";

/** Draws the audio waveform in the timeline. */
export const showWaveformAtom = atomWithStorage("editor.showWaveform", true);

/** Draws the frequency spectrum behind the waveform. */
export const showSpectrumAtom = atomWithStorage("editor.showSpectrum", true);

/** Shows the karaoke row under the waveform. */
export const showKaraokeAtom = atomWithStorage("editor.showKaraoke", false);

/** Number of tick intervals between two ruler labels. */
export const RULER_DIVISION_OPTIONS = [1, 2, 5, 10] as const;
export type RulerDivisions = (typeof RULER_DIVISION_OPTIONS)[number];
export const DEFAULT_RULER_DIVISIONS: RulerDivisions = 5;

/** Maps a stored value to one of the allowed options, falling back to the default. */
export const normalizeRulerDivisions = (value: number): RulerDivisions =>
  RULER_DIVISION_OPTIONS.find((option) => option === value) ??
  DEFAULT_RULER_DIVISIONS;

export const rulerDivisionsAtom = atomWithStorage<number>(
  "editor.rulerDivisions",
  DEFAULT_RULER_DIVISIONS,
);
