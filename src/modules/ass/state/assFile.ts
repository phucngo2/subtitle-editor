import { atom } from "jotai";
import type { AssFileTarget } from "@/modules/ass/utils/fileTargetStorage";

/** The `.ass` file that Save writes to, chosen by Save As. It is restored from IndexedDB on the first Save after a reload. */
export const assFileAtom = atom<AssFileTarget | null>(null);
