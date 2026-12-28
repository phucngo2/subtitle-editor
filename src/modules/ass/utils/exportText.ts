import { formatAssTime } from "./ass";
import { assTextToCue } from "./cues";
import type { SubtitleItem } from "./types";

export type ExportFormat = "copy" | "md" | "txt" | "srt" | "vtt";

/** ASS times are "H:MM:SS.cc"; SRT times are "HH:MM:SS,mmm". */
export type TimeFormat = "ass" | "srt";

export type ExportScope =
  | { kind: "selected"; ids: readonly string[] }
  | { kind: "all" }
  | { kind: "styles"; names: readonly string[] };

export type ExportOptions = {
  format: ExportFormat;
  withTimestamps: boolean;
  timeFormat: TimeFormat;
};

/** SRT and WebVTT always carry timestamps, so the timestamp options only apply to copy, .md and .txt. */
export const isTimedFormat = (format: ExportFormat) =>
  format === "srt" || format === "vtt";

export const EXPORT_EXTENSION: Record<Exclude<ExportFormat, "copy">, string> = {
  md: "md",
  txt: "txt",
  srt: "srt",
  vtt: "vtt",
};

/** Picks the subtitles in the scope, in start-time order. Comment lines are never rendered, so they are skipped. */
export const selectExportItems = (
  events: readonly SubtitleItem[],
  scope: ExportScope,
): SubtitleItem[] => {
  let items: SubtitleItem[];
  if (scope.kind === "all") {
    items = [...events];
  } else if (scope.kind === "selected") {
    const ids = new Set(scope.ids);
    items = events.filter((event) => ids.has(event.id));
  } else {
    const names = new Set(scope.names);
    items = events.filter((event) => names.has(event.style));
  }
  return items
    .filter((event) => !event.comment)
    .sort((a, b) => a.start - b.start);
};

/** Returns the visible text lines, with override tags removed and \N or \n treated as line breaks. */
export const toPlainLines = (text: string): string[] =>
  text
    .replace(/\{[^}]*\}/g, "")
    .split(/\\[Nn]/)
    .map((line) => line.replace(/\\h/g, " ").trim());

const pad = (value: number, length = 2) => String(value).padStart(length, "0");

/** Formats milliseconds as "HH:MM:SS<separator>mmm", the shared shape of SRT and WebVTT times. */
const formatClock = (ms: number, separator: string) => {
  const total = Math.max(0, Math.round(ms));
  const millis = total % 1000;
  const totalSeconds = Math.floor(total / 1000);
  const seconds = totalSeconds % 60;
  const minutes = Math.floor(totalSeconds / 60) % 60;
  const hours = Math.floor(totalSeconds / 3600);
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}${separator}${pad(millis, 3)}`;
};

const formatTime = (ms: number, timeFormat: TimeFormat) =>
  timeFormat === "ass" ? formatAssTime(ms) : formatClock(ms, ",");

/** Formats the subtitles for the chosen format. Returns the full file content, or the clipboard text for "copy". */
export const formatExport = (
  items: readonly SubtitleItem[],
  options: ExportOptions,
): string => {
  const { format } = options;

  if (format === "srt" || format === "vtt") {
    const separator = format === "srt" ? "," : ".";
    const cues = items.map((item, index) => {
      const time = `${formatClock(item.start, separator)} --> ${formatClock(item.end, separator)}`;
      // Italic, bold, underline and strikeout survive as HTML tags, which both formats support.
      const body = assTextToCue(item.text);
      // SRT cues are numbered; WebVTT cue identifiers are optional, so they are omitted.
      return format === "srt"
        ? `${index + 1}\n${time}\n${body}`
        : `${time}\n${body}`;
    });
    const header = format === "vtt" ? ["WEBVTT"] : [];
    return [...header, ...cues].join("\n\n") + "\n";
  }

  const lines = items.map((item) => {
    const text = toPlainLines(item.text).join(" ");
    if (!options.withTimestamps) return text;
    const start = formatTime(item.start, options.timeFormat);
    const end = formatTime(item.end, options.timeFormat);
    return `[${start} - ${end}] ${text}`;
  });

  // Markdown joins plain lines into one paragraph, so each subtitle becomes a list item.
  if (format === "md") {
    return (
      lines.map((line) => `- ${line}`).join("\n") + (lines.length ? "\n" : "")
    );
  }
  return lines.join("\n") + (lines.length ? "\n" : "");
};
