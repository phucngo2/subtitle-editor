import { describe, expect, it } from "vitest";
import {
  listOverrideTags,
  overrideTagName,
} from "@/modules/ass/utils/overrideTags";
import { addOverrideTag, removeOverrideTag } from "@/modules/tools/utils/tags";

describe("ASS override tags", () => {
  it("keeps nested transforms and vector clips intact", () => {
    const text =
      "{\\fnTimes New Roman\\rAlternate\\t(0,1000,\\fs40\\clip(m 0 0 l 10 10))\\fs20}text";
    expect(listOverrideTags(text)).toEqual([
      "\\fnTimes New Roman",
      "\\rAlternate",
      "\\t(0,1000,\\fs40\\clip(m 0 0 l 10 10))",
      "\\fs20",
    ]);
    expect(removeOverrideTag(text, "fs")).toBe(
      "{\\fnTimes New Roman\\rAlternate\\t(0,1000,\\fs40\\clip(m 0 0 l 10 10))}text",
    );
    expect(removeOverrideTag(text, "t")).toBe(
      "{\\fnTimes New Roman\\rAlternate\\fs20}text",
    );
  });

  it("recognizes tag names with text arguments, numeric prefixes, and karaoke case", () => {
    expect(
      [
        "\\fnArial",
        "\\rMyStyle",
        "\\1c&HFF&",
        "\\K20",
        "\\kf20",
        "\\fscx90",
      ].map(overrideTagName),
    ).toEqual(["fn", "r", "1c", "K", "kf", "fscx"]);
  });

  it("recognizes overlapping tag names and text arguments containing parentheses", () => {
    const tags = [
      "\\b1",
      "\\blur2",
      "\\bord3",
      "\\xbord4",
      "\\fs32",
      "\\fscx120",
      "\\fsp2",
      "\\fr45",
      "\\frz30",
      "\\alpha&H80&",
      "\\an7",
      "\\a5",
      "\\fad(100,200)",
      "\\fade(0,255,0,0,100,200,300)",
      "\\clip(0,0,20,20)",
      "\\iclip(m 0 0 l 20 20)",
      "\\k20",
      "\\K20",
      "\\kf20",
      "\\ko20",
      "\\kt20",
      "\\fnFont (Alternate",
      "\\rStyle (Alternate",
    ];
    expect(listOverrideTags(`{${tags.join("")}}text`)).toEqual(tags);
    expect(tags.map(overrideTagName)).toEqual([
      "b",
      "blur",
      "bord",
      "xbord",
      "fs",
      "fscx",
      "fsp",
      "fr",
      "frz",
      "alpha",
      "an",
      "a",
      "fad",
      "fade",
      "clip",
      "iclip",
      "k",
      "K",
      "kf",
      "ko",
      "kt",
      "fn",
      "r",
    ]);
  });

  it("adds multiple transforms without deleting existing animation", () => {
    expect(
      addOverrideTag("{\\t(0,500,\\fs40)}text", "\\t(500,1000,\\fs20)"),
    ).toBe("{\\t(0,500,\\fs40)\\t(500,1000,\\fs20)}text");
  });

  it("does not rewrite unrelated or incomplete nested tags", () => {
    const text = "{\\t(0,500,\\fs40\\bord2}text";
    expect(removeOverrideTag(text, "fs")).toBe(text);
    expect(addOverrideTag(text, "\\b1")).toBe(`{\\b1${text.slice(1)}`);
  });
});
