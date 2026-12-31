import { describe, expect, it } from "vitest";
import {
  boxOrigin,
  defaultAnchor,
  readAlignment,
  readClipInverse,
  readTypesettingTags,
  setClipInverse,
  writeTypesettingTags,
} from "@/modules/typesetting/utils/typesetting";

describe("readTypesettingTags", () => {
  it("reads position, rotation, scale and clip from override blocks", () => {
    const tags = readTypesettingTags(
      "{\\pos(10.5,20)\\frz-30\\fscx120\\fscy80\\clip(1,2,3,4)}Hi",
    );
    expect(tags).toEqual({
      pos: { x: 10.5, y: 20 },
      org: null,
      frz: -30,
      fscx: 120,
      fscy: 80,
      clip: { x1: 1, y1: 2, x2: 3, y2: 4 },
    });
  });

  it("ignores tag-like text outside override blocks", () => {
    expect(readTypesettingTags("\\pos(1,2) visible").pos).toBeNull();
  });

  it("reads an \\iclip rectangle and reports it as inverse", () => {
    const text = "{\\iclip(1,2,3,4)}Hi";
    expect(readTypesettingTags(text).clip).toEqual({
      x1: 1,
      y1: 2,
      x2: 3,
      y2: 4,
    });
    expect(readClipInverse(text)).toBe(true);
    expect(readClipInverse("{\\clip(1,2,3,4)}Hi")).toBe(false);
  });
});

describe("rectangle clip editing", () => {
  it("keeps \\iclip when the rectangle is moved", () => {
    expect(
      writeTypesettingTags("{\\iclip(1,2,3,4)}Hi", {
        clip: { x1: 5, y1: 6, x2: 7, y2: 8 },
      }),
    ).toBe("{\\iclip(5,6,7,8)}Hi");
  });

  it("switches between \\clip and \\iclip without changing the rectangle", () => {
    expect(setClipInverse("{\\clip(1,2,3,4)}Hi", true)).toBe(
      "{\\iclip(1,2,3,4)}Hi",
    );
    expect(setClipInverse("{\\iclip(1,2,3,4)}Hi", false)).toBe(
      "{\\clip(1,2,3,4)}Hi",
    );
  });

  it("leaves text without a rectangle clip unchanged", () => {
    expect(setClipInverse("{\\pos(1,2)}Hi", true)).toBe("{\\pos(1,2)}Hi");
  });
});

describe("writeTypesettingTags", () => {
  it("replaces an existing tag and keeps the visible text", () => {
    const result = writeTypesettingTags("{\\pos(1,2)}Hello \\pos(9,9)", {
      pos: { x: 5, y: 6 },
    });
    expect(result).toBe("{\\pos(5,6)}Hello \\pos(9,9)");
  });

  it("adds a missing tag to the first existing block", () => {
    expect(writeTypesettingTags("{\\an8}Hi", { frz: 45 })).toBe(
      "{\\frz45\\an8}Hi",
    );
  });

  it("creates a block when the text has none", () => {
    expect(writeTypesettingTags("Hi", { org: { x: 3, y: 4 } })).toBe(
      "{\\org(3,4)}Hi",
    );
  });

  it("round-trips the values it writes", () => {
    const written = writeTypesettingTags("Hi", {
      pos: { x: 100, y: 200 },
      clip: { x1: 0, y1: 0, x2: 50, y2: 60 },
    });
    expect(readTypesettingTags(written)).toMatchObject({
      pos: { x: 100, y: 200 },
      clip: { x1: 0, y1: 0, x2: 50, y2: 60 },
    });
  });

  it("does not read or overwrite animated tags inside transforms", () => {
    const text = "{\\t(0,1000,\\fscx150)\\fscx100}Hi";
    expect(readTypesettingTags(text).fscx).toBe(100);
    expect(writeTypesettingTags(text, { fscx: 120 })).toBe(
      "{\\t(0,1000,\\fscx150)\\fscx120}Hi",
    );
    expect(
      writeTypesettingTags("{\\t(0,1000,\\fscx150)}Hi", { fscx: 120 }),
    ).toBe("{\\fscx120\\t(0,1000,\\fscx150)}Hi");
  });
});

describe("readAlignment", () => {
  it("prefers the \\an override over the style alignment", () => {
    expect(readAlignment("{\\an8}Hi", 2)).toBe(8);
    expect(readAlignment("Hi", 2)).toBe(2);
  });
});

describe("boxOrigin", () => {
  it("hangs the box from the anchor for top-left and places it above for bottom alignments", () => {
    expect(boxOrigin(7, { x: 100, y: 100 }, 40, 20)).toEqual({
      x: 100,
      y: 100,
    });
    expect(boxOrigin(1, { x: 100, y: 100 }, 40, 20)).toEqual({ x: 100, y: 80 });
  });

  it("centres the box on the anchor for middle-centre", () => {
    expect(boxOrigin(5, { x: 100, y: 100 }, 40, 20)).toEqual({ x: 80, y: 90 });
  });
});

describe("defaultAnchor", () => {
  const playRes = { x: 1920, y: 1080 };
  const margins = { left: 10, right: 20, vertical: 30 };

  it("places bottom-left and top-right anchors at the margins", () => {
    expect(defaultAnchor(1, margins, playRes)).toEqual({ x: 10, y: 1050 });
    expect(defaultAnchor(9, margins, playRes)).toEqual({ x: 1900, y: 30 });
  });

  it("centres the bottom-centre anchor", () => {
    expect(defaultAnchor(2, margins, playRes)).toEqual({ x: 960, y: 1050 });
  });
});
