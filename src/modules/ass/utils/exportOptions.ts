import type { LineEnding } from "@/modules/settings/state/preferences";

export type ExportEncoding = { bom: boolean; lineEnding: LineEnding };

const BYTE_ORDER_MARK = "\uFEFF";
const ILLEGAL_FILE_NAME_CHARS = /[\\/:*?"<>|\u0000-\u001f]/g;

/** Applies the export encoding: the line endings, then an optional UTF-8 byte order mark. */
export const encodeAssText = (
  text: string,
  { bom, lineEnding }: ExportEncoding,
): string => {
  const lf = text.replace(/\r\n/g, "\n");
  const body = lineEnding === "crlf" ? lf.replace(/\n/g, "\r\n") : lf;
  return bom ? BYTE_ORDER_MARK + body : body;
};

/**
 * Builds the file name from a pattern. `{video}` becomes the video name without its extension,
 * or "subtitles" when no video is open. The `.ass` extension is added when missing.
 */
export const exportFileName = (
  pattern: string,
  videoName: string | null,
): string => {
  const video = videoName ? videoName.replace(/\.[^.]*$/, "") : "";
  // A function replacer keeps `$` sequences in the video name literal.
  const filled = (pattern.trim() || "{video}.ass").replace(
    /\{video\}/g,
    () => video || "subtitles",
  );
  const name =
    filled.replace(ILLEGAL_FILE_NAME_CHARS, "_").trim() || "subtitles";
  return /\.ass$/i.test(name) ? name : `${name}.ass`;
};

/** Joins an export folder and file name, using the separator the folder already uses. */
export const joinExportPath = (folder: string, name: string): string => {
  const trimmed = folder.trim();
  if (!trimmed) return name;
  if (/[/\\]$/.test(trimmed)) return trimmed + name;
  const separator =
    trimmed.includes("\\") && !trimmed.includes("/") ? "\\" : "/";
  return trimmed + separator + name;
};
