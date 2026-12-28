import { atom } from "jotai";
import { atomWithStorage } from "jotai/utils";
import type { SubtitleFilter } from "../utils/editor/subtitles";

/** Optional subtitle list columns. The index, times, style and text are always shown. */
export type ListColumn = "layer" | "actor" | "effect" | "margins" | "stats";

export const LIST_COLUMN_OPTIONS: { value: ListColumn; label: string }[] = [
  { value: "layer", label: "Layer" },
  { value: "actor", label: "Actor" },
  { value: "effect", label: "Effect" },
  { value: "margins", label: "Margins" },
  { value: "stats", label: "Characters, LLL and CPS" },
];

export const listColumnsAtom = atomWithStorage<ListColumn[]>(
  "subtitleList.columns",
  ["actor", "stats"],
);

export const EMPTY_LIST_FILTER: SubtitleFilter = {
  query: "",
  styles: [],
  hideComments: false,
};

/** Narrows the rows the subtitle list shows. Kept per session, so a reload shows every line. */
export const listFilterAtom = atom<SubtitleFilter>(EMPTY_LIST_FILTER);
