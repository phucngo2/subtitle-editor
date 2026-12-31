import { atom } from "jotai";
import { atomWithStorage } from "jotai/utils";

export type CollectorAction =
  "check" | "folder" | "scriptFolder" | "zip" | "symlink" | "embed";

export const collectorActionAtom = atomWithStorage<CollectorAction>(
  "fontCollector.action",
  "check",
);
export const collectorDestinationAtom = atomWithStorage(
  "fontCollector.destination",
  "",
);
/** Font files added by hand, kept until the app closes. */
export const addedFontFilesAtom = atom<File[]>([]);
