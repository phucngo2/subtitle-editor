import { isTauri } from "@tauri-apps/api/core";
import { save } from "@tauri-apps/plugin-dialog";
import { writeTextFile } from "@tauri-apps/plugin-fs";

const MIME_TYPES: Record<string, string> = {
  md: "text/markdown",
  txt: "text/plain",
  srt: "application/x-subrip",
  vtt: "text/vtt",
  json: "application/json",
};

/**
 * Saves text through the native save dialog in Tauri, or downloads it in a browser.
 * Returns false when the user cancels the native dialog.
 */
export const saveTextFile = async (
  name: string,
  content: string,
  extension: string,
): Promise<boolean> => {
  if (isTauri()) {
    const path = await save({
      defaultPath: name,
      filters: [{ name: extension.toUpperCase(), extensions: [extension] }],
    });
    if (!path) return false;
    await writeTextFile(path, content);
    return true;
  }
  const type = MIME_TYPES[extension] ?? "text/plain";
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
  return true;
};
