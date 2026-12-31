import { atom } from "jotai";

/** Media file chosen in the File dialog. The editor loads it and clears this atom. */
export const pendingMediaFileAtom = atom<File | null>(null);

/** Media file currently loaded in the editor, or null. Macros decode its audio on demand. */
export const loadedMediaFileAtom = atom<File | null>(null);

/**
 * A separate audio file played alongside the video, or null. The video stays the clock for picture
 * and playhead; the audio file is what the listener hears and what the waveform shows.
 */
export const audioTrackFileAtom = atom<File | null>(null);

/** Audio file chosen in the File dialog. The player attaches it and clears this atom. */
export const pendingAudioFileAtom = atom<File | null>(null);

/** Asks the player to close the video or the attached audio track. The player clears it once handled. */
export const mediaCloseRequestAtom = atom<"video" | "audio" | null>(null);

/** Pixel size of the loaded video, or null for audio-only or no media. */
export const videoResolutionAtom = atom<{ x: number; y: number } | null>(null);

/** Video display zoom relative to fitting the frame. 1 fits; larger values scroll the frame. */
export const videoZoomAtom = atom<number>(1);

/** Display aspect ratio override, such as 4/3 for anamorphic sources. Null shows the source aspect. */
export const videoAspectAtom = atom<number | null>(null);

/**
 * A blank picture of a chosen size and color, played from a generated silent track, for timing and
 * typesetting without a video. It applies while `file` is the loaded media.
 */
export type DummyVideo = {
  file: File;
  width: number;
  height: number;
  color: string;
};
export const dummyVideoAtom = atom<DummyVideo | null>(null);
