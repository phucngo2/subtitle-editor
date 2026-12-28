import { atom } from "jotai";

/** Media file chosen in the File dialog. The editor loads it and clears this atom. */
export const pendingMediaFileAtom = atom<File | null>(null);

/** Pixel size of the loaded video, or null for audio-only or no media. */
export const videoResolutionAtom = atom<{ x: number; y: number } | null>(null);

/** Video display zoom relative to fitting the frame. 1 fits; larger values scroll the frame. */
export const VIDEO_ZOOM_OPTIONS = [0.5, 0.75, 1, 1.5, 2] as const;
export const videoZoomAtom = atom<number>(1);

/** Display aspect ratio override, such as 4/3 for anamorphic sources. Null shows the source aspect. */
export const VIDEO_ASPECT_OPTIONS: { label: string; value: number | null }[] = [
  { label: "Source", value: null },
  { label: "4:3", value: 4 / 3 },
  { label: "16:9", value: 16 / 9 },
  { label: "1.85:1", value: 1.85 },
  { label: "2.35:1", value: 2.35 },
];
export const videoAspectAtom = atom<number | null>(null);

/**
 * A blank picture of a chosen size and colour, played from a generated silent track, for timing and
 * typesetting without a video. It applies while `file` is the loaded media.
 */
export type DummyVideo = {
  file: File;
  width: number;
  height: number;
  color: string;
};
export const dummyVideoAtom = atom<DummyVideo | null>(null);
