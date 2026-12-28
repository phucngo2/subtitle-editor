import { invoke, isTauri } from "@tauri-apps/api/core";
import { open, save } from "@tauri-apps/plugin-dialog";
import { VIDEO_EXTENSIONS } from "@/modules/ass/config/fileTypes";

/** Snapshots and audio extraction run ffmpeg on the local machine, so only the desktop app offers them. */
export const canExportMedia = (): boolean => isTauri();

/** Opens a native picker for the source video. Returns `null` when the user cancels. */
export const pickMediaSource = async (): Promise<string | null> =>
  open({
    multiple: false,
    directory: false,
    filters: [{ name: "Video", extensions: VIDEO_EXTENSIONS }],
  });

/** Asks for a save path for a PNG or JPEG frame. Returns `null` when the user cancels. */
export const pickSnapshotPath = (): Promise<string | null> =>
  save({
    defaultPath: "snapshot.png",
    filters: [{ name: "Image", extensions: ["png", "jpg", "jpeg"] }],
  });

/** Asks for a save path for the extracted audio. Returns `null` when the user cancels. */
export const pickAudioPath = (): Promise<string | null> =>
  save({
    defaultPath: "audio.wav",
    filters: [{ name: "Audio", extensions: ["wav", "m4a", "mp3"] }],
  });

/** Saves the frame at `timeMs` from `source` to `output`. */
export const exportSnapshot = (
  source: string,
  timeMs: number,
  output: string,
  hardwareDecoding: boolean,
): Promise<void> =>
  invoke("export_snapshot", {
    path: source,
    timeMs: Math.round(timeMs),
    output,
    hardwareDecoding,
  });

/** Saves the first audio track of `source` to `output`. */
export const extractAudio = (source: string, output: string): Promise<void> =>
  invoke("extract_audio", { path: source, output });
