import { invoke, isTauri } from "@tauri-apps/api/core";
import { open, save } from "@tauri-apps/plugin-dialog";
import { writeFile } from "@tauri-apps/plugin-fs";

const ZIP_NAME = "fonts.zip";

export const joinPath = (folder: string, name: string) =>
  `${folder.replace(/[\\/]+$/, "")}/${name}`;

export const parentFolder = (path: string) =>
  path.replace(/[\\/][^\\/]*$/, "") || "/";

/** A folder typed for the zip action gets the default archive name. */
export const zipDestination = (path: string) =>
  !path || /\.zip$/i.test(path) ? path : joinPath(path, ZIP_NAME);

/** A zip file left over from the zip action becomes its folder. */
export const folderDestination = (path: string) =>
  /\.zip$/i.test(path) ? parentFolder(path) : path;

export const browseFolder = async (current: string) =>
  await open({ directory: true, defaultPath: current || undefined });

export const browseZip = async (current: string) =>
  await save({
    defaultPath: current || ZIP_NAME,
    filters: [{ name: "Zip Archives", extensions: ["zip"] }],
  });

/** Desktop only. Existing fonts are kept, and existing zip files are replaced. */
export const writeCollectedFile = async (path: string, bytes: Uint8Array) =>
  (await invoke<boolean>("write_collected_file", bytes, {
    headers: { "x-path": encodeURIComponent(path) },
  }))
    ? "copied"
    : "exists";

/** macOS and Linux only. */
export const linkSystemFont = async (id: number, folder: string) =>
  (await invoke<boolean>("link_system_font", { id, folder }))
    ? "symlinked"
    : "exists";

/** Saves the archive on web and mobile. Returns false when the user cancels. */
export const downloadZip = async (bytes: Uint8Array<ArrayBuffer>) => {
  if (isTauri()) {
    const path = await browseZip("");
    if (!path) return false;
    await writeFile(path, bytes);
    return true;
  }
  const url = URL.createObjectURL(
    new Blob([bytes], { type: "application/zip" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = ZIP_NAME;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
  return true;
};
