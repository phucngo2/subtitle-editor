import { atom } from "jotai";

/** The Find query to highlight in the subtitle list and text area. Null when the Find dialog is closed. */
export type FindHighlight = {
  query: string;
  matchCase: boolean;
  useRegex: boolean;
};

export const findHighlightAtom = atom<FindHighlight | null>(null);
