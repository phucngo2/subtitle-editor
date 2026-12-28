import { atom } from "jotai";
import { atomWithStorage } from "jotai/utils";
import type { ListColumn } from "@/modules/subtitles/config/subtitleList";
import type { SubtitleFilter } from "@/modules/subtitles/utils/subtitles";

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

/** Shows the filter bar above the subtitle list. While hidden, the list ignores the filter. */
export const showListFilterAtom = atomWithStorage(
  "subtitleList.showFilter",
  true,
);
