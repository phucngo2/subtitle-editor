import { atom } from "jotai";
import type { DialogId } from "../config/navigation";

/** The dialog shown in the shared modal, or null when none is open. */
export const dialogAtom = atom<DialogId | null>(null);

/** Selected subtitle ids. The last id is the active subtitle. */
export const selectedIdsAtom = atom<string[]>([]);

/** Set to ask the subtitle list to scroll a subtitle into view. */
export const revealAtom = atom<{ id: string } | null>(null);

/** Asks the media player to seek or play a range. Lets dialogs drive playback; the player clears it once handled. */
export type MediaRequest =
  { kind: "seek"; ms: number } | { kind: "play"; start: number; end: number };

export const mediaRequestAtom = atom<MediaRequest | null>(null);
