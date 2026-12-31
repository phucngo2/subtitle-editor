import type { AssExtraSection, AssScript } from "@/modules/ass/utils/types";
import { readFontNames } from "./fontMetadata";

const FONTS_SECTION = "Fonts";
/** Bytes per data line. 60 bytes encode to 80 characters, the length Aegisub writes. */
const BYTES_PER_LINE = 60;
const UU_OFFSET = 33;
const FONT_HEADER = /^fontname:\s*(.+)$/i;

export type EmbeddedFont = {
  /** File name from the `fontname:` line, for example `Arial.ttf`. */
  fileName: string;
  names: string[];
  error?: string;
};

/** Encodes bytes in the UU format ASS uses for embedded fonts: 6 bits per character, offset by 33. */
export const encodeUu = (bytes: Uint8Array): string[] => {
  const lines: string[] = [];
  for (let start = 0; start < bytes.length; start += BYTES_PER_LINE) {
    const end = Math.min(start + BYTES_PER_LINE, bytes.length);
    let line = "";
    for (let i = start; i < end; i += 3) {
      const b0 = bytes[i];
      const b1 = i + 1 < end ? bytes[i + 1] : 0;
      const b2 = i + 2 < end ? bytes[i + 2] : 0;
      const values = [
        b0 >> 2,
        ((b0 & 3) << 4) | (b1 >> 4),
        ((b1 & 15) << 2) | (b2 >> 6),
        b2 & 63,
      ];
      line += values
        .slice(0, Math.min(end - i + 1, 4))
        .map((value) => String.fromCharCode(value + UU_OFFSET))
        .join("");
    }
    lines.push(line);
  }
  return lines;
};

/** Decodes the data lines of one embedded font back into bytes. */
export const decodeUu = (lines: string[]): Uint8Array => {
  const data = lines.join("");
  if (data.length % 4 === 1 || /[^\x21-\x60]/.test(data))
    throw new Error("Invalid ASS embedded-font encoding.");
  const bytes: number[] = [];
  for (let i = 0; i < data.length; i += 4) {
    const count = Math.min(data.length - i, 4);
    const [c0, c1, c2, c3] = [0, 1, 2, 3].map((offset) =>
      offset < count ? data.charCodeAt(i + offset) - UU_OFFSET : 0,
    );
    bytes.push(((c0 << 2) | (c1 >> 4)) & 255);
    if (count >= 3) bytes.push(((c1 << 4) | (c2 >> 2)) & 255);
    if (count === 4) bytes.push(((c2 << 6) | c3) & 255);
  }
  return Uint8Array.from(bytes);
};

/** Splits a `[Fonts]` section into its entries: each `fontname:` line followed by its data lines. */
const parseEntries = (lines: string[]) => {
  const entries: { fileName: string; data: string[] }[] = [];
  for (const line of lines) {
    const header = FONT_HEADER.exec(line.trim());
    if (header) {
      entries.push({ fileName: header[1].trim(), data: [] });
    } else if (line.trim() && entries.length > 0) {
      entries[entries.length - 1].data.push(line.trim());
    }
  }
  return entries;
};

const fontsSectionOf = (script: AssScript) =>
  script.extraSections?.find(
    (section) =>
      section.name.trim().toLowerCase() === FONTS_SECTION.toLowerCase(),
  );

/** The fonts embedded in the script's `[Fonts]` section. */
export const listEmbeddedFonts = (script: AssScript): EmbeddedFont[] =>
  parseEntries(fontsSectionOf(script)?.lines ?? []).map(
    ({ fileName, data }) => {
      try {
        return { fileName, names: readFontNames(decodeUu(data)) };
      } catch (error) {
        return { fileName, names: [], error: String(error) };
      }
    },
  );

/** The embedded files, decoded only when read. */
export const embeddedFontFiles = (script: AssScript) =>
  parseEntries(fontsSectionOf(script)?.lines ?? []).map(
    ({ fileName, data }) => ({ fileName, decode: () => decodeUu(data) }),
  );

/** Replaces the `[Fonts]` section with the given entries. An empty list removes the section. */
const withEntries = (
  script: AssScript,
  entries: { fileName: string; data: string[] }[],
): AssScript => {
  const others = (script.extraSections ?? []).filter(
    (section) => section !== fontsSectionOf(script),
  );
  const lines = entries.flatMap(({ fileName, data }) => [
    `fontname: ${fileName}`,
    ...data,
  ]);
  const section: AssExtraSection = {
    name: FONTS_SECTION,
    lines,
    afterEvents: false,
  };
  const extraSections = lines.length > 0 ? [...others, section] : others;
  return { ...script, extraSections };
};

/**
 * Preserves the real file name so regular, bold and italic files can coexist.
 */
export const embedFont = (
  script: AssScript,
  fileName: string,
  bytes: Uint8Array,
): AssScript => {
  if (!fileName.trim() || /[\r\n/\\]/.test(fileName))
    throw new Error("The font file name is invalid.");
  readFontNames(bytes);
  const entries = parseEntries(fontsSectionOf(script)?.lines ?? []).filter(
    (entry) => entry.fileName.toLowerCase() !== fileName.toLowerCase(),
  );
  return withEntries(script, [...entries, { fileName, data: encodeUu(bytes) }]);
};

/** Removes the embedded font with the given file name. */
export const removeEmbeddedFont = (
  script: AssScript,
  fileName: string,
): AssScript =>
  withEntries(
    script,
    parseEntries(fontsSectionOf(script)?.lines ?? []).filter(
      (entry) => entry.fileName !== fileName,
    ),
  );
