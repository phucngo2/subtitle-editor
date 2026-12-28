import { invoke, isTauri } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { VIDEO_EXTENSIONS } from "@/modules/ass/config/fileTypes";

/** Frame detection needs ffprobe on the local machine, so it is only offered in the desktop app. */
export const canDetectFrameTimes = (): boolean => isTauri();

/**
 * Reads an Aegisub timecodes file (v2): one frame time in milliseconds per line.
 * Blank lines and lines starting with `#` are ignored, including the `# timecode format v2` header.
 * Returns sorted, unique times in milliseconds plus the number of lines skipped.
 */
export const parseTimecodes = (
  text: string,
): { times: number[]; skipped: number } => {
  const times = new Set<number>();
  let skipped = 0;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === "" || line.startsWith("#")) continue;
    const ms = Number(line);
    if (!Number.isFinite(ms) || ms < 0) {
      skipped += 1;
      continue;
    }
    times.add(ms);
  }
  return { times: [...times].sort((a, b) => a - b), skipped };
};

/** Converts frame times in seconds, such as ffprobe output, to sorted unique milliseconds. */
export const frameTimesFromSeconds = (seconds: number[]): number[] =>
  [...new Set(seconds.map((value) => value * 1000))].sort((a, b) => a - b);

/**
 * Opens a native video picker, then reads every frame time with ffprobe on the Rust side.
 * Returns `null` when the user cancels. Throws with the reason when ffprobe is missing or fails.
 */
export const detectFrameTimesFromVideo = async (): Promise<number[] | null> => {
  const path = await open({
    multiple: false,
    directory: false,
    filters: [{ name: "Video", extensions: VIDEO_EXTENSIONS }],
  });
  if (!path) return null;
  const seconds = await invoke<number[]>("detect_frame_times", { path });
  return frameTimesFromSeconds(seconds);
};
