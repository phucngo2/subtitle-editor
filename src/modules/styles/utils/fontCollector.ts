import type { AssScript } from "@/modules/ass/utils/types";
import { fontNamesMatch, readFontFaces, type FontFace } from "./fontMetadata";
import { collectFontUsage, type FontUsage } from "./fontUsage";

export type FontSource = {
  fileName: string;
  /** Where the file is, as shown in the log. */
  label: string;
  /** Known names, which avoid loading unrelated files. */
  families?: string[];
  /** Set for installed fonts, the only ones that can be symlinked. */
  systemId?: number;
  load: () => Promise<Uint8Array>;
};

export type CollectedFont = FontSource & { bytes: Uint8Array };

/** Aegisub's log colours: 0 default, 1 green, 2 red, 3 orange. */
export type Log = (text: string, color?: 0 | 1 | 2 | 3) => void;

export type CopyResult = "copied" | "exists" | "symlinked";

const MATROSKA_WARNING_BYTES = 32 * 1024 * 1024;

const describeMissing = (missing: number[]) => {
  const chars = missing.map((code) => String.fromCodePoint(code));
  const blank = (char: string) => /\s/u.test(char);
  return (
    chars.filter((char) => !blank(char)).join("") +
    chars
      .filter(blank)
      .map((char) => {
        const code = char.codePointAt(0) as number;
        const hex = code.toString(16).toUpperCase().padStart(4, "0");
        return `\n - U+${hex}${code === 0xa0 ? " NO-BREAK SPACE (\\h)" : ""}`;
      })
      .join("")
  );
};

const printUsage = (usage: FontUsage, log: Log) => {
  let text = "";
  if (usage.styles.length)
    text += `Used in styles:\n${usage.styles.map((s) => `  - ${s}\n`).join("")}`;
  if (usage.lines.length) text += `Used on lines: ${usage.lines.join(" ")}\n`;
  log(`${text}\n`, 2);
};

/** Finds the file for every font the script renders and reports problems to the log. */
export const findFonts = async (
  script: AssScript,
  sources: FontSource[],
  log: Log,
): Promise<CollectedFont[]> => {
  log("Parsing file\n");
  const { usages, missingStyles } = collectFontUsage(script);
  for (const { style } of missingStyles)
    log(`Style '${style}' does not exist\n`, 2);
  let missing = missingStyles.length;
  let missingGlyphs = 0;

  const loaded = new Map<
    FontSource,
    { bytes: Uint8Array; faces: FontFace[] } | null
  >();
  const open = async (source: FontSource) => {
    let font = loaded.get(source);
    if (font === undefined) {
      try {
        const bytes = await source.load();
        font = { bytes, faces: readFontFaces(bytes) };
      } catch (error) {
        log(`* Could not read ${source.label}: ${String(error)}\n`, 3);
        font = null;
      }
      loaded.set(source, font);
    }
    return font;
  };

  log("Searching for font files\n");
  const results = new Map<FontSource, CollectedFont>();
  for (const usage of usages) {
    if (!usage.chars.size && !usage.drawing) continue;
    if (!usage.chars.size)
      log(
        `Font '${usage.font}' is used in a drawing, but not in any text.\n`,
        3,
      );

    let best:
      | { source: FontSource; bytes: Uint8Array; face: FontFace; cost: number }
      | undefined;
    for (const source of sources) {
      if (source.families && !fontNamesMatch(source.families, usage.font))
        continue;
      const font = await open(source);
      for (const face of font?.faces ?? []) {
        if (!fontNamesMatch(face.names, usage.font)) continue;
        const cost =
          (face.italic === usage.italic ? 0 : 10000) +
          Math.abs(face.weight - (usage.bold ? 700 : 400));
        if (!best || cost < best.cost)
          best = { source, bytes: font!.bytes, face, cost };
      }
    }

    if (!best) {
      log(`Could not find font '${usage.font}'\n`, 2);
      printUsage(usage, log);
      missing++;
      continue;
    }
    const { source, bytes, face } = best;
    if (!results.has(source)) {
      log(`Found '${usage.font}' at '${source.label}'\n`);
      results.set(source, { ...source, bytes });
    }
    const fakeBold = usage.bold && !face.bold;
    const fakeItalic = usage.italic && !face.italic;
    if (fakeBold) log(`'${usage.font}' does not have a bold variant.\n`, 3);
    if (fakeItalic)
      log(`'${usage.font}' does not have an italic variant.\n`, 3);

    const { hasGlyph } = face;
    const absent = hasGlyph
      ? [...usage.chars].filter((c) => !hasGlyph(c)).sort((a, b) => a - b)
      : [];
    if (absent.length) {
      log(
        absent.length > 50
          ? `'${usage.font}' is missing ${absent.length} glyphs used.\n`
          : `'${usage.font}' is missing the following glyphs used: ${describeMissing(absent)}\n`,
        2,
      );
      printUsage(usage, log);
      missingGlyphs++;
    } else if (fakeBold || fakeItalic) printUsage(usage, log);
  }
  log("Done\n\n");

  if (!missing) log("All fonts found.\n", 1);
  else
    log(
      missing === 1
        ? "One font could not be found\n"
        : `${missing} fonts could not be found.\n`,
      2,
    );
  if (missingGlyphs)
    log(
      missingGlyphs === 1
        ? "One font was found, but was missing glyphs used in the script.\n"
        : `${missingGlyphs} fonts were found, but were missing glyphs used in the script.\n`,
      2,
    );
  return [...results.values()];
};

/** Copies each collected font and logs the outcome. A thrown error fails only that file. */
export const copyFonts = async (
  fonts: CollectedFont[],
  copy: (font: CollectedFont) => Promise<CopyResult>,
  log: Log,
) => {
  let allCopied = true;
  let total = 0;
  for (const font of fonts) {
    total += font.bytes.length;
    try {
      const result = await copy(font);
      if (result === "exists")
        log(`* ${font.fileName} already exists on destination.\n`, 3);
      else
        log(
          `* ${result === "copied" ? "Copied" : "Symlinked"} ${font.label}.\n`,
          1,
        );
    } catch (error) {
      log(`* Failed to copy ${font.label}: ${String(error)}\n`, 2);
      allCopied = false;
    }
  }
  if (allCopied) log("Done. All fonts copied.\n", 1);
  else log("Done. Some fonts could not be copied.\n", 2);
  if (total > MATROSKA_WARNING_BYTES)
    log(
      "Over 32 MB of fonts were copied. Some of the fonts may not be loaded by the player if they are all attached to a Matroska file.\n",
      2,
    );
};
