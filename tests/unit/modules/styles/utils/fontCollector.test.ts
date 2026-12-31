import { describe, expect, it } from "vitest";
import { createEmptyScript } from "@/modules/ass/utils/ass";
import type { AssScript, SubtitleItem } from "@/modules/ass/utils/types";
import { createStyle } from "@/modules/styles/utils/styles";
import {
  copyFonts,
  findFonts,
  type CollectedFont,
  type FontSource,
} from "@/modules/styles/utils/fontCollector";
import { readFontFaces } from "@/modules/styles/utils/fontMetadata";
import { collectFontUsage } from "@/modules/styles/utils/fontUsage";
import { fontFixture } from "./fontFixture";

const line = (text: string, over: Partial<SubtitleItem> = {}) => ({
  id: text,
  layer: 0,
  start: 0,
  end: 1000,
  style: "Default",
  name: "",
  marginL: 0,
  marginR: 0,
  marginV: 0,
  effect: "",
  text,
  comment: false,
  ...over,
});

const script = (...events: SubtitleItem[]): AssScript => ({
  ...createEmptyScript(),
  styles: [{ ...createStyle("Default"), Fontname: "Arial" }],
  events,
});

const source = (
  fileName: string,
  bytes: Uint8Array,
  over: Partial<FontSource> = {},
): FontSource => ({
  fileName,
  label: fileName,
  load: async () => bytes,
  ...over,
});

const collect = async (
  input: ReturnType<typeof script>,
  sources: FontSource[],
) => {
  let log = "";
  const fonts = await findFonts(input, sources, (text) => (log += text));
  return { files: fonts.map((font) => font.fileName), log };
};

describe("collectFontUsage", () => {
  it("tracks fonts, styles, characters and lines through override tags", () => {
    const input = script(
      line("skipped", { comment: true }),
      line(
        "a\\N{\\fnVerdana\\b1\\i1}b\\h{\\rAlt}c{\\r}d{\\fn0\\b700}e{\\fn\\b}f",
      ),
      line("x", { style: "Gone" }),
      line("{\\p1}m 0 0{\\p0}{comment\\t(\\fnIgnored)}"),
    );
    input.styles.push({
      ...createStyle("Alt"),
      Fontname: "@Gothic",
      Bold: "-1",
    });

    const { usages, missingStyles } = collectFontUsage(input);
    const summary = usages.map((usage) => ({
      ...usage,
      chars: String.fromCodePoint(...usage.chars),
    }));

    expect(missingStyles).toEqual([{ style: "Gone", line: 3 }]);
    const base = { drawing: false, styles: [], lines: [] };
    expect(summary).toEqual([
      {
        ...base,
        font: "Arial",
        bold: false,
        italic: false,
        chars: "adf",
        drawing: true,
        styles: ["Default"],
        lines: [2],
      },
      {
        ...base,
        font: "Gothic",
        bold: true,
        italic: false,
        chars: "c",
        styles: ["Alt"],
      },
      {
        ...base,
        font: "Verdana",
        bold: true,
        italic: true,
        chars: "b\u00a0",
        lines: [2],
      },
      {
        ...base,
        font: "Arial",
        bold: true,
        italic: false,
        chars: "e",
        lines: [2],
      },
    ]);
  });
});

describe("readFontFaces", () => {
  const has = (cmap: [number, number, number[]], text: string) => {
    const [face] = readFontFaces(fontFixture("A", { cmap }));
    return Array.from(text, (c) => face.hasGlyph!(c.codePointAt(0)!));
  };

  it("reads weight and italic", () => {
    const [face] = readFontFaces(
      fontFixture("A", { weight: 700, italic: true }),
    );
    expect(face).toMatchObject({ bold: true, italic: true, weight: 700 });
    expect(face.hasGlyph).toBeNull();
  });

  it("reads segmented, trimmed, byte and symbol character maps", () => {
    // Format 4: A-B by delta, C-D through the glyph array (D is missing), then the end segment.
    const segmented = [
      ...[4, 0, 0, 6, 0, 0, 0],
      ...[66, 68, 0xffff, 0],
      ...[65, 67, 0xffff],
      ...[-64, 0, 1],
      ...[0, 4, 0],
      ...[9, 0],
    ];
    expect(has([3, 1, segmented], "ABCD@Z😀")).toEqual([
      true,
      true,
      true,
      false,
      false,
      false,
      false,
    ]);
    expect(has([0, 3, [6, 14, 0, 65, 2, 5, 0]], "ABC")).toEqual([
      true,
      false,
      false,
    ]);
    const bytes = new Array<number>(128).fill(0);
    bytes[32] = 0x0100; // Byte 64 is missing and byte 65 ("A") is present.
    bytes[32] = 0x0001;
    expect(has([1, 0, [0, 262, 0, ...bytes]], "AB")).toEqual([true, false]);
    expect(has([3, 0, [6, 12, 0, 0xf041, 1, 5]], "AB")).toEqual([true, false]);
  });

  it("leaves unsupported character maps unknown", () => {
    const [face] = readFontFaces(fontFixture("A", { cmap: [3, 1, [2, 6, 0]] }));
    expect(face.hasGlyph).toBeNull();
  });
});

describe("findFonts", () => {
  it("picks the closest face and reports fake styles and missing glyphs", async () => {
    const result = await collect(script(line("ab{\\b1\\i1}c\\h")), [
      source("bold.ttf", fontFixture("Arial", { weight: 700, chars: "abc" })),
      source("regular.ttf", fontFixture("Arial", { weight: 400, chars: "a" })),
      source("unrelated.ttf", fontFixture("Verdana"), {
        families: ["Verdana"],
        load: () => Promise.reject(new Error("must not load")),
      }),
    ]);

    expect(result.files).toEqual(["regular.ttf", "bold.ttf"]);
    expect(result.log).toContain("Found 'Arial' at 'regular.ttf'");
    expect(result.log).toContain(
      "'Arial' is missing the following glyphs used: b\nUsed in styles:\n  - Default",
    );
    expect(result.log).not.toContain("bold variant");
    expect(result.log).toContain("'Arial' does not have an italic variant.");
    expect(result.log).toContain(
      "\n - U+00A0 NO-BREAK SPACE (\\h)\nUsed on lines: 1",
    );
    expect(result.log).toContain(
      "2 fonts were found, but were missing glyphs used in the script.",
    );
    expect(result.log).toContain("All fonts found.");
  });

  it("reports missing fonts, styles, unreadable files and drawing-only fonts", async () => {
    const input = script(
      line("{\\p1}m 0 0"),
      line("{\\fnNowhere}x"),
      line("y", { style: "Gone" }),
    );
    const result = await collect(input, [
      source("broken.ttf", new Uint8Array(4)),
      source("arial.ttf", fontFixture()),
    ]);

    expect(result.files).toEqual(["arial.ttf"]);
    expect(result.log).toContain("Style 'Gone' does not exist");
    expect(result.log).toContain("Could not read broken.ttf");
    expect(result.log).toContain(
      "Font 'Arial' is used in a drawing, but not in any text.",
    );
    expect(result.log).toContain(
      "Could not find font 'Nowhere'\nUsed on lines: 2",
    );
    expect(result.log).toContain("2 fonts could not be found.");
  });

  it("warns about a missing bold variant and many missing glyphs", async () => {
    const text = Array.from({ length: 51 }, (_, i) =>
      String.fromCharCode(0x100 + i),
    ).join("");
    const result = await collect(script(line(`{\\b1}${text}`)), [
      source("a.ttf", fontFixture("Arial", { chars: "" })),
    ]);
    expect(result.log).toContain("'Arial' does not have a bold variant.");
    expect(result.log).toContain("'Arial' is missing 51 glyphs used.");
    expect(result.log).toContain("One font was found, but was missing glyphs");
  });
});

describe("copyFonts", () => {
  const font = (fileName: string, size = 1): CollectedFont => ({
    ...source(fileName, new Uint8Array()),
    bytes: { length: size } as Uint8Array,
  });
  const run = async (
    fonts: CollectedFont[],
    copy: Parameters<typeof copyFonts>[1],
  ) => {
    let log = "";
    await copyFonts(fonts, copy, (text) => (log += text));
    return log;
  };

  it("logs each outcome and the Matroska warning", async () => {
    const log = await run(
      [font("a.ttf", 33 * 1024 * 1024), font("b.ttf"), font("c.ttf")],
      async ({ fileName }) =>
        ({ "a.ttf": "copied", "b.ttf": "exists", "c.ttf": "symlinked" })[
          fileName
        ] as "copied",
    );
    expect(log).toContain("* Copied a.ttf.");
    expect(log).toContain("* b.ttf already exists on destination.");
    expect(log).toContain("* Symlinked c.ttf.");
    expect(log).toContain("Done. All fonts copied.");
    expect(log).toContain("Over 32 MB");
  });

  it("continues after a failure", async () => {
    const log = await run(
      [font("a.ttf"), font("b.ttf")],
      async ({ fileName }) => {
        if (fileName === "a.ttf") throw new Error("Access denied");
        return "copied";
      },
    );
    expect(log).toContain("* Failed to copy a.ttf: Error: Access denied");
    expect(log).toContain("* Copied b.ttf.");
    expect(log).toContain("Done. Some fonts could not be copied.");
  });
});
