import { describe, expect, it } from "vitest";
import {
  createEmptyScript,
  parseAss,
  serializeAss,
} from "@/modules/ass/utils/ass";
import {
  decodeUu,
  embedFont,
  encodeUu,
  listEmbeddedFonts,
  removeEmbeddedFont,
} from "@/modules/styles/utils/embeddedFonts";
import { fontFixture } from "./fontFixture";

const bytesOf = (length: number) =>
  Uint8Array.from({ length }, (_, i) => (i * 37 + 11) & 255);

describe("UU encoding", () => {
  it.each([0, 1, 2, 3, 59, 60, 61, 120, 1000])(
    "round-trips exactly %i bytes",
    (length) => {
      const input = bytesOf(length);
      const output = decodeUu(encodeUu(input));
      expect(output).toEqual(input);
    },
  );

  it("writes 60 bytes per line as 80 characters", () => {
    const lines = encodeUu(bytesOf(121));
    expect(lines.map((line) => line.length)).toEqual([80, 80, 2]);
  });

  it("matches libass's encoding for incomplete groups", () => {
    expect(encodeUu(Uint8Array.of(0))).toEqual(["!!"]);
    expect(encodeUu(Uint8Array.of(0, 0))).toEqual(["!!!"]);
    expect(encodeUu(Uint8Array.of(255, 255, 255))).toEqual(["````"]);
    expect(() => decodeUu(["!"])).toThrow("Invalid");
    expect(() => decodeUu(["  "])).toThrow("Invalid");
  });
});

describe("embedded fonts", () => {
  it("embeds a font and lists it by family", () => {
    const script = embedFont(
      createEmptyScript(),
      "unrelated-name.ttf",
      fontFixture(),
    );
    expect(listEmbeddedFonts(script)).toEqual([
      { fileName: "unrelated-name.ttf", names: ["Arial"] },
    ]);
  });

  it("replaces the same file without dropping other faces in its family", () => {
    let script = embedFont(createEmptyScript(), "arial.ttf", fontFixture());
    script = embedFont(script, "arial-bold.ttf", fontFixture());
    script = embedFont(script, "ARIAL.TTF", fontFixture());
    expect(listEmbeddedFonts(script)).toEqual([
      { fileName: "arial-bold.ttf", names: ["Arial"] },
      { fileName: "ARIAL.TTF", names: ["Arial"] },
    ]);
  });

  it("removes a font and drops the section when it is empty", () => {
    let script = embedFont(createEmptyScript(), "Arial.ttf", fontFixture());
    script = embedFont(script, "Verdana.ttf", fontFixture("Verdana"));
    script = removeEmbeddedFont(script, "Arial.ttf");
    expect(listEmbeddedFonts(script).map((f) => f.fileName)).toEqual([
      "Verdana.ttf",
    ]);
    script = removeEmbeddedFont(script, "Verdana.ttf");
    expect(script.extraSections ?? []).toEqual([]);
  });

  it("keeps the [Fonts] section through serialize and parse", () => {
    const script = embedFont(createEmptyScript(), "Arial.ttf", fontFixture());
    const parsed = parseAss(serializeAss(script));
    expect(listEmbeddedFonts(parsed)).toEqual([
      { fileName: "Arial.ttf", names: ["Arial"] },
    ]);
  });

  it("reports invalid embedded font data rather than trusting the filename", () => {
    const script = createEmptyScript();
    script.extraSections = [
      {
        name: "Fonts",
        lines: ["fontname: Arial.ttf", "!!!!"],
        afterEvents: false,
      },
    ];
    expect(listEmbeddedFonts(script)[0]).toMatchObject({
      names: [],
      error: expect.any(String),
    });
    expect(() => embedFont(script, "font\nname.ttf", fontFixture())).toThrow(
      "file name",
    );
    expect(() => embedFont(script, "Arial.ttf", Uint8Array.of(1))).toThrow();
  });
});
