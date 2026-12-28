import { invoke, isTauri } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { VIDEO_EXTENSIONS } from "@/modules/ass/config/fileTypes";
import { keyframeTimesFromSeconds } from "./keyframes";

/** Detection needs ffprobe on the local machine, so it is only offered in the desktop app. */
export const canDetectKeyframes = (): boolean => isTauri();

/**
 * Opens a native video picker, then reads the keyframes with ffprobe on the Rust side.
 * Returns `null` when the user cancels. Throws with the reason when ffprobe is missing or fails.
 */
export const detectKeyframesFromVideo = async (): Promise<number[] | null> => {
  const path = await open({
    multiple: false,
    directory: false,
    filters: [{ name: "Video", extensions: VIDEO_EXTENSIONS }],
  });
  if (!path) return null;
  const seconds = await invoke<number[]>("detect_keyframes", { path });
  return keyframeTimesFromSeconds(seconds);
};
