/** Optional subtitle list columns. The index, times, style and text are always shown. */
export type ListColumn = "layer" | "actor" | "effect" | "margins" | "stats";

export const LIST_COLUMN_OPTIONS: { value: ListColumn; label: string }[] = [
  { value: "layer", label: "Layer" },
  { value: "actor", label: "Actor" },
  { value: "effect", label: "Effect" },
  { value: "margins", label: "Margins" },
  { value: "stats", label: "Characters, LLL and CPS" },
];
