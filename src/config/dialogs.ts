import { Bold, Italic, Strikethrough, Underline } from "lucide-react";
import type { ExportFormat } from "@/modules/ass/utils/exportText";
import type { WrapStyle, YcbcrMatrix } from "@/modules/ass/utils/ass";
import type { ResampleMode } from "@/modules/tools/utils/resample";

/** Option lists and presets shown in the editing and tool dialogs. */

export const EXPORT_FORMAT_OPTIONS: {
  value: ExportFormat;
  label: string;
  description: string;
}[] = [
  {
    value: "copy",
    label: "Clipboard",
    description: "Copy the subtitles to the clipboard.",
  },
  {
    value: "md",
    label: "Markdown",
    description: "Save the subtitles as a Markdown file (.md).",
  },
  {
    value: "txt",
    label: "Text",
    description: "Save the subtitles as a plain text file (.txt).",
  },
  {
    value: "srt",
    label: "SubRip",
    description: "Save the subtitles as a SubRip subtitle file (.srt).",
  },
  {
    value: "vtt",
    label: "WebVTT",
    description: "Save the subtitles as a WebVTT subtitle file (.vtt).",
  },
];

export const EXPORT_TIME_FORMAT_OPTIONS = [
  { value: "ass", label: "ASS  0:01:02.50" },
  { value: "srt", label: "SRT  00:01:02,500" },
];

export type EffectChoice =
  "keep" | "none" | "banner" | "scroll up" | "scroll down";

export const EFFECT_OPTIONS: { value: EffectChoice; label: string }[] = [
  { value: "keep", label: "Keep current" },
  { value: "none", label: "None" },
  { value: "banner", label: "Banner" },
  { value: "scroll up", label: "Scroll up" },
  { value: "scroll down", label: "Scroll down" },
];

export const RESAMPLE_MODES: {
  value: ResampleMode;
  label: string;
  description: string;
}[] = [
  {
    value: "stretch",
    label: "Stretch",
    description: "Scales each axis independently to the destination size.",
  },
  {
    value: "addBorders",
    label: "Add borders",
    description:
      "Keeps the aspect ratio and centres the frame, adding borders.",
  },
  {
    value: "removeBorders",
    label: "Remove borders",
    description: "Keeps the aspect ratio and crops the overflow.",
  },
  {
    value: "manual",
    label: "Manual",
    description:
      "Stretches to the destination, then applies the margin offsets.",
  },
];

export const TAG_PRESETS: { label: string; tag: string }[] = [
  { label: "Bold", tag: "\\b1" },
  { label: "Not bold", tag: "\\b0" },
  { label: "Italic", tag: "\\i1" },
  { label: "Underline", tag: "\\u1" },
  { label: "Strike-out", tag: "\\s1" },
];

export const WRAP_STYLES: { value: WrapStyle; label: string }[] = [
  { value: "0", label: "0 - Smart wrapping, top line wider" },
  { value: "1", label: "1 - End-of-line wrapping" },
  { value: "2", label: "2 - No word wrapping" },
  { value: "3", label: "3 - Smart wrapping, bottom line wider" },
];

export const SCRIPT_INFO_FIELDS: { key: string; label: string }[] = [
  { key: "Title", label: "Title" },
  { key: "Original Script", label: "Original script" },
  { key: "Original Translation", label: "Translation" },
  { key: "Original Editing", label: "Editing" },
  { key: "Original Timing", label: "Timing" },
  { key: "Synch Point", label: "Synch point" },
  { key: "Script Updated By", label: "Updated by" },
  { key: "Update Details", label: "Update details" },
];

export const YCBCR_MATRICES: { value: YcbcrMatrix; label: string }[] = [
  { value: "None", label: "None - use the video's matrix" },
  { value: "TV.601", label: "TV.601 - BT.601, limited range" },
  { value: "TV.709", label: "TV.709 - BT.709, limited range" },
  { value: "TV.FCC", label: "TV.FCC - FCC, limited range" },
  { value: "TV.240M", label: "TV.240M - SMPTE 240M, limited range" },
  { value: "PC.601", label: "PC.601 - BT.601, full range" },
  { value: "PC.709", label: "PC.709 - BT.709, full range" },
  { value: "PC.FCC", label: "PC.FCC - FCC, full range" },
  { value: "PC.240M", label: "PC.240M - SMPTE 240M, full range" },
];

export type FontStatus = "bundled" | "installed" | "missing" | "unknown";

export const FONT_STATUS: Record<FontStatus, { label: string; color: string }> =
  {
    bundled: { label: "Bundled", color: "green" },
    installed: { label: "Installed", color: "blue" },
    missing: { label: "Missing", color: "red" },
    unknown: { label: "Unknown", color: "gray" },
  };

export const STYLE_TOGGLES = [
  { key: "Bold", label: "Bold", icon: Bold },
  { key: "Italic", label: "Italic", icon: Italic },
  { key: "Underline", label: "Underline", icon: Underline },
  { key: "StrikeOut", label: "Strikeout", icon: Strikethrough },
] as const;
