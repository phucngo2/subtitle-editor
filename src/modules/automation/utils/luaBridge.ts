import { createSubtitleItem } from "@/modules/ass/utils/ass";
import type {
  AssScript,
  AssStyle,
  SubtitleItem,
} from "@/modules/ass/utils/types";
import type { DialogAnswer } from "../types/lua";

/** A line as Aegisub macros see it. Keys follow Aegisub's line tables. */
type LuaLine = Record<string, string | number | boolean | undefined>;

type ColumnType = "string" | "number" | "bool";

/** Maps each [V4+ Styles] column to its Aegisub style field. MarginV is margin_t in Aegisub. */
const STYLE_FIELDS: [column: string, key: string, type: ColumnType][] = [
  ["Name", "name", "string"],
  ["Fontname", "fontname", "string"],
  ["Fontsize", "fontsize", "number"],
  ["PrimaryColour", "color1", "string"],
  ["SecondaryColour", "color2", "string"],
  ["OutlineColour", "color3", "string"],
  ["BackColour", "color4", "string"],
  ["Bold", "bold", "bool"],
  ["Italic", "italic", "bool"],
  ["Underline", "underline", "bool"],
  ["StrikeOut", "strikeout", "bool"],
  ["ScaleX", "scale_x", "number"],
  ["ScaleY", "scale_y", "number"],
  ["Spacing", "spacing", "number"],
  ["Angle", "angle", "number"],
  ["BorderStyle", "borderstyle", "number"],
  ["Outline", "outline", "number"],
  ["Shadow", "shadow", "number"],
  ["Alignment", "align", "number"],
  ["MarginL", "margin_l", "number"],
  ["MarginR", "margin_r", "number"],
  ["MarginV", "margin_t", "number"],
  ["Encoding", "encoding", "number"],
];

export type MacroChangeSummary = {
  changed: number;
  added: number;
  removed: number;
  /** True when the info or style sections changed. */
  headerChanged: boolean;
};

/** One control of a dialog a macro displayed, as Aegisub's aegisub.dialog.display takes it. */
export type DialogControl = { class: string; name?: string } & Record<
  string,
  unknown
>;

/** A config dialog a macro is waiting on, from aegisub.dialog.display. */
export type PendingConfigDialog = {
  kind: "config";
  controls: DialogControl[];
  buttons: string[];
};

/** A file picker a macro is waiting on, from aegisub.dialog.open or aegisub.dialog.save. */
export type PendingFileDialog = {
  kind: "open" | "save";
  title: string;
  default_dir: string;
  default_file: string;
  wildcards: string;
  allow_multiple?: boolean;
  must_exist?: boolean;
};

/** A dialog the macro is waiting on. The UI shows it and re-runs the macro with the answer. */
export type PendingDialog = PendingConfigDialog | PendingFileDialog;

/**
 * The answer to a file picker, replayed in order. `value` is absent when the user cancelled,
 * which the macro sees as nil.
 */
export type FileDialogAnswer = { value?: string | string[] };

/** A file the macro asked to write with aegisub.write_file. Written when the user applies it. */
export type FileWrite = { path: string; text: string };

/** Context the macro reads through aegisub.video_size, audio_peaks, and frame_from_ms. */
export type MacroContext = {
  fps: number;
  videoSize: { width: number; height: number } | null;
  audio: { peaksPerSecond: number; count: number } | null;
  /** Number of frames with real timestamps; 0 when frame times are not known. */
  frameCount: number;
  dialogs: DialogAnswer[];
  fileDialogs?: FileDialogAnswer[];
  /** Text of the files the user picked, keyed by the path the picker returned. */
  files?: Record<string, string>;
};

/**
 * Result from a macro run. `cancelled` means the macro called aegisub.cancel().
 * `pendingDialog` means the macro needs an answer and must run again with it.
 */
export type MacroRunResult =
  | { cancelled: true; log: string[] }
  | { cancelled: false; pendingDialog: PendingDialog; log: string[] }
  | {
      cancelled: false;
      script: AssScript;
      selected: string[];
      log: string[];
      summary: MacroChangeSummary;
      filesWritten: FileWrite[];
    };

export type MacroListing = {
  entries: { name: string; description: string; kind: "macro" | "filter" }[];
};


const toLuaStyleValue = (value: string, type: ColumnType) => {
  if (type === "bool") return value === "-1";
  if (
    type === "number" &&
    value.trim() !== "" &&
    Number.isFinite(Number(value))
  )
    return Number(value);
  return value;
};

const fromLuaStyleValue = (value: LuaLine[string], type: ColumnType) => {
  if (type === "bool") return value === true ? "-1" : "0";
  return String(value);
};

const styleToLua = (style: AssStyle): LuaLine => {
  const line: LuaLine = { class: "style" };
  for (const [column, key, type] of STYLE_FIELDS) {
    if (column in style) line[key] = toLuaStyleValue(style[column], type);
  }
  return line;
};

const eventToLua = (item: SubtitleItem): LuaLine => ({
  class: "dialogue",
  id: item.id,
  layer: item.layer,
  start_time: item.start,
  end_time: item.end,
  style: item.style,
  actor: item.name,
  margin_l: item.marginL,
  margin_r: item.marginR,
  margin_t: item.marginV,
  margin_b: item.marginV,
  effect: item.effect,
  text: item.text,
  comment: item.comment,
});

const numberOr = (value: LuaLine[string], fallback: number) =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;

const stringOr = (value: LuaLine[string], fallback: string) =>
  typeof value === "string" ? value : fallback;

const sameEvent = (a: SubtitleItem, b: SubtitleItem) =>
  (Object.keys(a) as (keyof SubtitleItem)[]).every((key) => a[key] === b[key]);

/** Serializes the script, selection, and media context as the JSON the macro prelude reads. */
export const buildMacroInput = (
  script: AssScript,
  selectedIds: string[],
  context: MacroContext,
): string => {
  const lines: LuaLine[] = [
    ...Object.entries(script.info).map(([key, value]) => ({
      class: "info",
      key,
      value,
    })),
    ...script.styles.map(styleToLua),
    ...script.events.map(eventToLua),
  ];
  return JSON.stringify({
    fps: context.fps,
    selected: selectedIds,
    lines,
    video: context.videoSize,
    audio: context.audio && {
      peaks_per_second: context.audio.peaksPerSecond,
      count: context.audio.count,
    },
    frame_count: context.frameCount,
    dialogs: context.dialogs,
    file_dialogs: context.fileDialogs ?? [],
    files: context.files ?? {},
  });
};

const fromLuaStyle = (line: LuaLine, base: AssStyle): AssStyle => {
  const style: AssStyle = { ...base };
  for (const [column, key, type] of STYLE_FIELDS) {
    if (line[key] !== undefined)
      style[column] = fromLuaStyleValue(line[key], type);
  }
  return style;
};

/**
 * A line keeps its id when it is the original line and no earlier line claimed that id.
 * Copies made by a macro get a fresh id.
 */
const fromLuaEvent = (
  line: LuaLine,
  base: SubtitleItem | undefined,
  usedIds: Set<string>,
): SubtitleItem => {
  const reuse = base !== undefined && !usedIds.has(base.id);
  const fallback = base ?? createSubtitleItem({ start: 0, end: 0 });
  const id = reuse ? base.id : crypto.randomUUID();
  usedIds.add(id);
  const item: SubtitleItem = {
    id,
    layer: numberOr(line.layer, fallback.layer),
    start: numberOr(line.start_time, fallback.start),
    end: numberOr(line.end_time, fallback.end),
    style: stringOr(line.style, fallback.style),
    name: stringOr(line.actor, fallback.name),
    marginL: numberOr(line.margin_l, fallback.marginL),
    marginR: numberOr(line.margin_r, fallback.marginR),
    marginV: numberOr(line.margin_t, fallback.marginV),
    effect: stringOr(line.effect, fallback.effect),
    text: stringOr(line.text, fallback.text),
    comment:
      typeof line.comment === "boolean" ? line.comment : fallback.comment,
  };
  return reuse && sameEvent(item, base) ? base : item;
};

/** Parses the JSON from a macro list call. */
export const parseMacroListing = (json: string): MacroListing =>
  JSON.parse(json) as MacroListing;

/**
 * Converts a macro's JSON output back into a script. Lines the macro left
 * untouched keep their original objects, so the summary only counts real changes.
 */
export const applyMacroOutput = (
  script: AssScript,
  json: string,
): MacroRunResult => {
  const output = JSON.parse(json) as {
    cancelled?: boolean;
    lines?: unknown;
    selected?: unknown;
    log?: unknown;
    pending_dialog?: unknown;
    files_written?: unknown;
  };
  const log = Array.isArray(output.log) ? output.log.map(String) : [];
  if (output.cancelled) return { cancelled: true, log };
  if (output.pending_dialog) {
    return {
      cancelled: false,
      pendingDialog: output.pending_dialog as PendingDialog,
      log,
    };
  }
  const filesWritten = Array.isArray(output.files_written)
    ? (output.files_written as FileWrite[])
    : [];

  // An empty Lua table serializes as {}, so any non-array means no lines.
  const lines = (Array.isArray(output.lines) ? output.lines : []) as LuaLine[];
  const selected = Array.isArray(output.selected)
    ? output.selected.map(String)
    : [];

  const info: Record<string, string> = {};
  const styles: AssStyle[] = [];
  const events: SubtitleItem[] = [];
  const usedIds = new Set<string>();
  const originalEvents = new Map(script.events.map((item) => [item.id, item]));
  const originalStyles = new Map(
    script.styles.map((style) => [style.Name, style]),
  );
  const template: AssStyle = script.styles[0] ?? {};

  for (const line of lines) {
    if (line.class === "info") {
      info[String(line.key)] = String(line.value ?? "");
    } else if (line.class === "style") {
      const name = stringOr(line.name, "Default");
      const base = originalStyles.get(name) ?? { ...template, Name: name };
      styles.push(fromLuaStyle(line, base));
    } else if (line.class === "dialogue") {
      const id = typeof line.id === "string" ? line.id : undefined;
      const base = id ? originalEvents.get(id) : undefined;
      events.push(fromLuaEvent(line, base, usedIds));
    }
  }

  const nextScript: AssScript = { ...script, info, styles, events };
  return {
    cancelled: false,
    script: nextScript,
    selected,
    log,
    summary: summarize(script, nextScript),
    filesWritten,
  };
};

const summarize = (before: AssScript, after: AssScript): MacroChangeSummary => {
  const beforeIds = new Map(before.events.map((item) => [item.id, item]));
  const afterIds = new Set(after.events.map((item) => item.id));
  let changed = 0;
  let added = 0;
  for (const item of after.events) {
    const original = beforeIds.get(item.id);
    if (!original) added += 1;
    else if (original !== item) changed += 1;
  }
  const removed = before.events.filter((item) => !afterIds.has(item.id)).length;
  const headerChanged =
    JSON.stringify(before.info) !== JSON.stringify(after.info) ||
    JSON.stringify(before.styles) !== JSON.stringify(after.styles);
  return { changed, added, removed, headerChanged };
};
