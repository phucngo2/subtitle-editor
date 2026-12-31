import type {
  AssExtraSection,
  AssScript,
  AssStyle,
  SubtitleItem,
} from "./types";

export const DEFAULT_STYLE_FORMAT = [
  "Name",
  "Fontname",
  "Fontsize",
  "PrimaryColour",
  "SecondaryColour",
  "OutlineColour",
  "BackColour",
  "Bold",
  "Italic",
  "Underline",
  "StrikeOut",
  "ScaleX",
  "ScaleY",
  "Spacing",
  "Angle",
  "BorderStyle",
  "Outline",
  "Shadow",
  "Alignment",
  "MarginL",
  "MarginR",
  "MarginV",
  "Encoding",
];

const EVENT_FORMAT = [
  "Layer",
  "Start",
  "End",
  "Style",
  "Name",
  "MarginL",
  "MarginR",
  "MarginV",
  "Effect",
  "Text",
];

/** Values of the Wrap style property. See the Script Properties docs. */
export const WRAP_STYLE_VALUES = ["0", "1", "2", "3"] as const;
export type WrapStyle = (typeof WRAP_STYLE_VALUES)[number];

/** Values of the YCbCr Matrix property. See the Resolution and Matrix docs. */
export const YCBCR_MATRIX_VALUES = [
  "None",
  "TV.601",
  "TV.709",
  "TV.FCC",
  "TV.240M",
  "PC.601",
  "PC.709",
  "PC.FCC",
  "PC.240M",
] as const;
export type YcbcrMatrix = (typeof YCBCR_MATRIX_VALUES)[number];

export type NewScriptDefaults = {
  scriptType: string;
  playResX: number;
  playResY: number;
  title: string;
  originalScript: string;
  wrapStyle: WrapStyle;
  yCbCrMatrix: YcbcrMatrix;
  scaledBorderAndShadow: boolean;
};

export const createEmptyScript = ({
  scriptType = "v4.00+",
  playResX = 1920,
  playResY = 1080,
  title = "",
  originalScript = "",
  wrapStyle = "0",
  yCbCrMatrix = "None",
  scaledBorderAndShadow = true,
}: Partial<NewScriptDefaults> = {}): AssScript => {
  return {
    info: {
      ScriptType: scriptType,
      ...(title ? { Title: title } : {}),
      ...(originalScript ? { "Original Script": originalScript } : {}),
      PlayResX: String(playResX),
      PlayResY: String(playResY),
      WrapStyle: wrapStyle,
      "YCbCr Matrix": yCbCrMatrix,
      ScaledBorderAndShadow: scaledBorderAndShadow ? "yes" : "no",
    },
    styleFormat: DEFAULT_STYLE_FORMAT,
    styles: [
      {
        Name: "Default",
        Fontname: "Arial",
        Fontsize: "48",
        PrimaryColour: "&H00FFFFFF",
        SecondaryColour: "&H000000FF",
        OutlineColour: "&H00000000",
        BackColour: "&H00000000",
        Bold: "0",
        Italic: "0",
        Underline: "0",
        StrikeOut: "0",
        ScaleX: "100",
        ScaleY: "100",
        Spacing: "0",
        Angle: "0",
        BorderStyle: "1",
        Outline: "2",
        Shadow: "2",
        Alignment: "2",
        MarginL: "10",
        MarginR: "10",
        MarginV: "10",
        Encoding: "1",
      },
    ],
    events: [],
  };
};

/** Parses "H:MM:SS", "H:MM:SS.cc" or "H:MM:SS.mmm" into milliseconds. */
export const parseAssTime = (value: string): number => {
  const match = /^(\d+):(\d{1,2}):(\d{1,2})(?:\.(\d{1,3}))?$/.exec(
    value.trim(),
  );
  if (!match) throw new Error(`Invalid ASS time: "${value}"`);
  const [, h, m, s, frac = ""] = match;
  const milliseconds = Number(frac.padEnd(3, "0"));
  return (Number(h) * 3600 + Number(m) * 60 + Number(s)) * 1000 + milliseconds;
};

/** Formats milliseconds as "H:MM:SS.cc". */
export const formatAssTime = (ms: number): string => {
  const totalCs = Math.max(0, Math.round(ms / 10));
  const cs = totalCs % 100;
  const totalSeconds = Math.floor(totalCs / 100);
  const s = totalSeconds % 60;
  const m = Math.floor(totalSeconds / 60) % 60;
  const h = Math.floor(totalSeconds / 3600);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${h}:${pad(m)}:${pad(s)}.${pad(cs)}`;
};

/** Formats milliseconds as "H:MM:SS.mmm" for display and editing. */
export const formatAssTimeMs = (ms: number): string => {
  const totalMs = Math.max(0, Math.round(ms));
  const millis = totalMs % 1000;
  const totalSeconds = Math.floor(totalMs / 1000);
  const s = totalSeconds % 60;
  const m = Math.floor(totalSeconds / 60) % 60;
  const h = Math.floor(totalSeconds / 3600);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${h}:${pad(m)}:${pad(s)}.${String(millis).padStart(3, "0")}`;
};

/** Splits into at most `count` fields; the last field keeps any commas. */
const splitFields = (value: string, count: number): string[] => {
  const parts = value.split(",");
  if (parts.length <= count) return parts;
  return [...parts.slice(0, count - 1), parts.slice(count - 1).join(",")];
};

const toInt = (value: string | undefined, fallback = 0): number => {
  const n = Number.parseInt(value ?? "", 10);
  return Number.isNaN(n) ? fallback : n;
};

const parseFormatLine = (value: string): string[] => {
  return value.split(",").map((name) => name.trim());
};

export const parseAss = (content: string): AssScript => {
  const script = createEmptyScript();
  script.info = {};
  script.styles = [];
  script.events = [];

  let section = "";
  let eventFormat = EVENT_FORMAT;
  let seenEvents = false;
  let extraSection: AssExtraSection | undefined;

  const lines = content.replace(/^\uFEFF/, "").split(/\r?\n/);
  if (lines[lines.length - 1] === "") lines.pop();
  for (const rawLine of lines) {
    const line = rawLine.trimStart();
    const sectionMatch = /^\[(.+)\]\s*$/.exec(line);
    if (sectionMatch) {
      section = sectionMatch[1].trim().toLowerCase();
      if (section === "events") seenEvents = true;
      if (
        section !== "script info" &&
        section !== "v4+ styles" &&
        section !== "v4 styles" &&
        section !== "events"
      ) {
        extraSection = {
          name: sectionMatch[1],
          lines: [],
          afterEvents: seenEvents,
        };
        (script.extraSections ??= []).push(extraSection);
      } else {
        extraSection = undefined;
      }
      continue;
    }
    if (extraSection) {
      extraSection.lines.push(rawLine);
      continue;
    }
    if (section === "script info" && line.startsWith(";")) {
      (script.infoComments ??= []).push(line.trimEnd());
      continue;
    }
    if (line.trim() === "" || line.startsWith(";")) continue;

    const colon = line.indexOf(":");
    if (colon === -1) continue;
    const key = line.slice(0, colon).trim();
    const keyLower = key.toLowerCase();
    const value = line.slice(colon + 1).trimStart();

    if (section === "script info") {
      script.info[key] = value.trimEnd();
    } else if (section === "v4+ styles" || section === "v4 styles") {
      if (keyLower === "format") {
        script.styleFormat = parseFormatLine(value);
      } else if (keyLower === "style") {
        const values = splitFields(value, script.styleFormat.length);
        const style: AssStyle = {};
        script.styleFormat.forEach((name, i) => {
          style[name] = values[i]?.trim() ?? "";
        });
        script.styles.push(style);
      }
    } else if (section === "events") {
      if (keyLower === "format") {
        eventFormat = parseFormatLine(value);
      } else if (keyLower === "dialogue" || keyLower === "comment") {
        const values = splitFields(value, eventFormat.length);
        const field = (name: string) => {
          const index = eventFormat.findIndex(
            (f) => f.toLowerCase() === name.toLowerCase(),
          );
          return index === -1
            ? undefined
            : name === "Text"
              ? values[index]
              : values[index]?.trim();
        };
        script.events.push({
          id: crypto.randomUUID(),
          layer: toInt(field("Layer")),
          start: parseAssTime(field("Start") ?? "0:00:00.00"),
          end: parseAssTime(field("End") ?? "0:00:00.00"),
          style: field("Style") || "Default",
          name: field("Name") ?? "",
          marginL: toInt(field("MarginL")),
          marginR: toInt(field("MarginR")),
          marginV: toInt(field("MarginV")),
          effect: field("Effect") ?? "",
          text: field("Text") ?? "",
          comment: keyLower === "comment",
        });
      }
    }
  }

  if (script.styles.length === 0) {
    script.styleFormat = DEFAULT_STYLE_FORMAT;
    script.styles = createEmptyScript().styles;
  }
  return script;
};

export const serializeAss = (script: AssScript): string => {
  const out: string[] = [];

  out.push("[Script Info]");
  out.push(...(script.infoComments ?? []));
  const info = { ScriptType: "v4.00+", ...script.info };
  for (const [key, value] of Object.entries(info)) {
    out.push(`${key}: ${value}`);
  }
  out.push("");

  out.push("[V4+ Styles]");
  out.push(`Format: ${script.styleFormat.join(", ")}`);
  for (const style of script.styles) {
    const values = script.styleFormat.map((name) => style[name] ?? "");
    out.push(`Style: ${values.join(",")}`);
  }
  out.push("");

  const appendExtraSections = (afterEvents: boolean) => {
    for (const section of script.extraSections ?? []) {
      if (section.afterEvents !== afterEvents) continue;
      out.push(`[${section.name}]`, ...section.lines);
    }
  };
  appendExtraSections(false);

  out.push("[Events]");
  out.push(`Format: ${EVENT_FORMAT.join(", ")}`);
  for (const event of script.events) {
    const values = [
      event.layer,
      formatAssTime(event.start),
      formatAssTime(event.end),
      event.style,
      event.name,
      event.marginL,
      event.marginR,
      event.marginV,
      event.effect,
      // A raw newline would break the line; ASS encodes line breaks as \N.
      event.text.replace(/\r?\n/g, "\\N"),
    ];
    out.push(`${event.comment ? "Comment" : "Dialogue"}: ${values.join(",")}`);
  }

  appendExtraSections(true);

  return out.join("\n") + "\n";
};

export const createSubtitleItem = (
  overrides: Partial<SubtitleItem> & Pick<SubtitleItem, "start" | "end">,
): SubtitleItem => {
  return {
    id: crypto.randomUUID(),
    layer: 0,
    style: "Default",
    name: "",
    marginL: 0,
    marginR: 0,
    marginV: 0,
    effect: "",
    text: "",
    comment: false,
    ...overrides,
  };
};
