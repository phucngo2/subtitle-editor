import { createEmptyScript, createSubtitleItem } from "./ass";
import type { AssScript, SubtitleItem } from "./types";

export type CueFormat = "srt" | "vtt";

/** File extensions the importer understands, mapped to their format. */
export const SUBTITLE_IMPORT_ACCEPT = ".ass,.ssa,.srt,.vtt";

export const subtitleFormatOf = (
  fileName: string,
): "ass" | CueFormat | null => {
  const extension = fileName.toLowerCase().split(".").pop();
  if (extension === "ass" || extension === "ssa") return "ass";
  if (extension === "srt" || extension === "vtt") return extension;
  return null;
};

/** Parses "HH:MM:SS,mmm", "HH:MM:SS.mmm" or WebVTT's short "MM:SS.mmm" into milliseconds. */
export const parseCueTime = (value: string): number => {
  const match = /^(?:(\d+):)?(\d{1,2}):(\d{1,2})[,.](\d{1,3})$/.exec(
    value.trim(),
  );
  if (!match) throw new Error(`Invalid subtitle time: "${value}"`);
  const [, h = "0", m, s, ms] = match;
  return (
    (Number(h) * 3600 + Number(m) * 60 + Number(s)) * 1000 +
    Number(ms.padEnd(3, "0"))
  );
};

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: "\\h",
  lrm: "",
  rlm: "",
};

const decodeEntities = (text: string) =>
  text.replace(/&(#x?[\da-f]+|[a-z]+);/gi, (whole, name: string) => {
    if (name.startsWith("#")) {
      const code =
        name[1].toLowerCase() === "x"
          ? parseInt(name.slice(2), 16)
          : parseInt(name.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : whole;
    }
    return ENTITIES[name.toLowerCase()] ?? whole;
  });

/** "#RRGGBB" or "RRGGBB" to ASS "&HBBGGRR&". Named colours are not converted. */
const htmlColorToAss = (value: string): string | null => {
  const hex = /^#?([\da-f]{6})$/i.exec(value.trim())?.[1];
  if (!hex) return null;
  const [r, g, b] = [hex.slice(0, 2), hex.slice(2, 4), hex.slice(4, 6)];
  return `&H${b}${g}${r}&`.toUpperCase();
};

const SIMPLE_TAGS: Record<string, string> = { i: "i", b: "b", u: "u", s: "s" };

/**
 * Converts SRT or WebVTT cue text to ASS text. Italic, bold, underline, strikeout and font colours
 * become override tags, line breaks become \N, and other markup is dropped. A WebVTT `<v Name>`
 * voice span is returned as the actor.
 */
export const cueTextToAss = (body: string): { text: string; actor: string } => {
  let actor = "";
  const text = body
    .replace(
      /<([/]?)([a-z]+)([^>]*)>/gi,
      (_, close: string, tag: string, rest: string) => {
        const name = tag.toLowerCase();
        if (SIMPLE_TAGS[name])
          return `{\\${SIMPLE_TAGS[name]}${close ? 0 : 1}}`;
        if (name === "font") {
          if (close) return "{\\c}";
          const color = /color\s*=\s*["']?([^"'\s>]+)/i.exec(rest)?.[1];
          const assColor = color ? htmlColorToAss(color) : null;
          return assColor ? `{\\c${assColor}}` : "";
        }
        if (name === "v" && !close && !actor) actor = rest.trim();
        return "";
      },
    )
    // WebVTT karaoke timestamps such as <00:01.500> are not tags the regex above matches.
    .replace(/<\d[\d:.]*>/g, "");
  return {
    text: decodeEntities(text).trim().replace(/\r?\n/g, "\\N"),
    actor,
  };
};

/**
 * Converts ASS text to SRT or WebVTT cue text, keeping italic, bold, underline and strikeout as
 * HTML tags. Other override tags are dropped, and any tag still open at the end is closed.
 */
export const assTextToCue = (text: string): string => {
  const open: string[] = [];
  const closeAll = () =>
    open
      .splice(0)
      .reverse()
      .map((tag) => `</${tag}>`)
      .join("");
  const converted = text.replace(/\{([^}]*)\}/g, (_, block: string) => {
    let out = "";
    for (const [, tag, value] of block.matchAll(/\\(r|[ibus](?=\d))(\d*)/g)) {
      if (tag === "r") {
        out += closeAll();
        continue;
      }
      const on = Number(value) > 0;
      const isOpen = open.includes(tag);
      if (on && !isOpen) {
        open.push(tag);
        out += `<${tag}>`;
      } else if (!on && isOpen) {
        open.splice(open.indexOf(tag), 1);
        out += `</${tag}>`;
      }
    }
    return out;
  });
  return (converted + closeAll())
    .replace(/\\h/g, " ")
    .split(/\\[Nn]/)
    .map((line) => line.trim())
    .join("\n");
};

/** Splits a file into blocks separated by blank lines, ignoring the BOM and Windows line endings. */
const blocksOf = (content: string) =>
  content
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .split(/\n{2,}/)
    .map((block) => block.split("\n"))
    .filter((lines) => lines.some((line) => line.trim() !== ""));

/** Reads SRT or WebVTT cues. Blocks without a valid timing line, and WebVTT NOTE, STYLE and REGION blocks, are skipped. */
export const parseCues = (
  content: string,
  format: CueFormat,
): Pick<SubtitleItem, "start" | "end" | "text" | "name">[] => {
  const cues: Pick<SubtitleItem, "start" | "end" | "text" | "name">[] = [];
  for (const lines of blocksOf(content)) {
    const first = lines[0].trim();
    if (
      format === "vtt" &&
      (/^WEBVTT\b/.test(first) || /^(NOTE|STYLE|REGION)\b/.test(first))
    )
      continue;
    const timingIndex = lines.findIndex((line) => line.includes("-->"));
    if (timingIndex === -1) continue;
    const [startText, rest = ""] = lines[timingIndex].split("-->");
    // WebVTT cue settings such as "align:start" follow the end time.
    const endText = rest.trim().split(/\s+/)[0] ?? "";
    let start: number;
    let end: number;
    try {
      start = parseCueTime(startText);
      end = parseCueTime(endText);
    } catch {
      continue;
    }
    const { text, actor } = cueTextToAss(
      lines.slice(timingIndex + 1).join("\n"),
    );
    cues.push({ start, end: Math.max(start, end), text, name: actor });
  }
  return cues;
};

/** Builds a script from SRT or WebVTT content. Every line uses the given style, or the default one. */
export const parseCueScript = (
  content: string,
  format: CueFormat,
  base: AssScript = createEmptyScript(),
): AssScript => {
  const cues = parseCues(content, format);
  if (cues.length === 0)
    throw new Error(`No ${format.toUpperCase()} subtitles found.`);
  const style = base.styles[0]?.Name ?? "Default";
  return {
    ...base,
    events: cues.map((cue) => createSubtitleItem({ ...cue, style })),
  };
};
