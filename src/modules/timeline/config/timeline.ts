/** Number of tick intervals between two ruler labels. */
export const RULER_DIVISION_OPTIONS = [1, 2, 5, 10] as const;
export type RulerDivisions = (typeof RULER_DIVISION_OPTIONS)[number];
export const DEFAULT_RULER_DIVISIONS: RulerDivisions = 5;
