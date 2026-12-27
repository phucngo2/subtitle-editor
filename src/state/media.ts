import { atom } from "jotai";

/** Media file chosen in the File dialog. The editor loads it and clears this atom. */
export const pendingMediaFileAtom = atom<File | null>(null);

/** Pixel size of the loaded video, or null for audio-only or no media. */
export const videoResolutionAtom = atom<{ x: number; y: number } | null>(null);
