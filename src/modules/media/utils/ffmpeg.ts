import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { FFMPEG_PROGRESS_EVENT } from "@/config/events";

export type FfmpegStatus = {
  ffmpegPath: string | null;
  ffprobePath: string | null;
  /** True when both tools were downloaded into the app's folder. */
  downloaded: boolean;
};

export type FfmpegProgress = {
  stage: "starting" | "downloading" | "unpacking" | "done";
  downloadedBytes: number | null;
  totalBytes: number | null;
};

/** FFmpeg is only managed by the desktop app. */
export const canManageFfmpeg = (): boolean => isTauri();

export const getFfmpegStatus = (): Promise<FfmpegStatus> =>
  invoke<FfmpegStatus>("ffmpeg_status");

export const getHardwareDecoders = async (): Promise<string[]> => {
  if (!isTauri()) return [];
  try {
    return await invoke<string[]>("ffmpeg_hwaccels");
  } catch {
    return [];
  }
};

/**
 * Downloads a static FFmpeg build into the app's folder. `onProgress` receives each stage update.
 * Resolves with the new status. Rejects with the reason when the download or unpack fails.
 */
export const downloadFfmpeg = async (
  onProgress: (progress: FfmpegProgress) => void,
): Promise<FfmpegStatus> => {
  const unlisten = await listen<FfmpegProgress>(
    FFMPEG_PROGRESS_EVENT,
    (event) => onProgress(event.payload),
  );
  try {
    return await invoke<FfmpegStatus>("download_ffmpeg");
  } finally {
    unlisten();
  }
};
