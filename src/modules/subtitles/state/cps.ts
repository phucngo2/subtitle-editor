import { atomWithStorage } from "jotai/utils";

export type CpsThresholds = {
  /** Characters per second at which the reading speed shows a warning. */
  warning: number;
  /** Characters per second at which the reading speed shows a danger. */
  danger: number;
};

export const DEFAULT_CPS_THRESHOLDS: CpsThresholds = {
  warning: 15,
  danger: 30,
};

export const cpsThresholdsAtom = atomWithStorage<CpsThresholds>(
  "editor.cpsThresholds",
  DEFAULT_CPS_THRESHOLDS,
);
