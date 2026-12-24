import { atom } from "jotai";

/** Media file chosen in the File dialog. The editor loads it and clears this atom. */
export const pendingMediaFileAtom = atom<File | null>(null);
