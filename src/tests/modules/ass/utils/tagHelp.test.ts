import { describe, expect, it } from "vitest";
import { tagHelpAt } from "@/modules/ass/utils/tagHelp";
import { tagHighlightSegments } from "@/modules/ass/utils/tagHighlight";

describe("ASS tag assistance", () => {
  it("shows help for the tag at the caret, including nested tags and incomplete blocks", () => {
    const text = "{\\t(0,500,\\fs40)";
    expect(tagHelpAt(text, text.length)).toContain("Font size");
    expect(tagHelpAt("text \\fs40", 10)).toBeNull();
    expect(tagHelpAt("{\\b1}text", 9)).toBeNull();
  });

  it("preserves text and combines find matches with override highlighting", () => {
    const text = "pre {\\b1\\t(0,500,\\fs40)} post";
    const segments = tagHighlightSegments(text, "fs", false, true);
    expect(segments.map((segment) => segment.text).join("")).toBe(text);
    expect(
      segments
        .filter((segment) => segment.category === "tag")
        .map((segment) => segment.text)
        .join(""),
    ).toBe("btfs");
    expect(
      segments.some(
        (segment) =>
          segment.text === "fs" && segment.match && segment.category === "tag",
      ),
    ).toBe(true);
  });

  it("splits override blocks into Aegisub-style categories", () => {
    const segments = tagHighlightSegments(
      "a{hi\\fnArial}\\Nb",
      "",
      false,
      true,
    );
    const categorised = segments.map(({ text, category }) => [text, category]);
    expect(categorised).toEqual([
      ["a", "text"],
      ["{", "brace"],
      ["hi", "comment"],
      ["\\", "slash"],
      ["fn", "tag"],
      ["Arial", "param"],
      ["}", "brace"],
      ["\\N", "linebreak"],
      ["b", "text"],
    ]);
  });

  it("colors drawing commands and alternating X/Y coordinates after \\p1", () => {
    const segments = tagHighlightSegments(
      "{\\p1}m 0 0 l 10 20",
      "",
      false,
      true,
    );
    const drawing = segments
      .filter((segment) => segment.category.startsWith("drawing"))
      .map(({ text, category }) => [text, category]);
    expect(drawing).toEqual([
      ["m", "drawingCommand"],
      ["0", "drawingX"],
      ["0", "drawingY"],
      ["l", "drawingCommand"],
      ["10", "drawingX"],
      ["20", "drawingY"],
    ]);
  });

  it("underlines only the spline endpoint coordinates of b commands", () => {
    const segments = tagHighlightSegments(
      "{\\p1}m 0 0 b 1 2 3 4 5 6",
      "",
      false,
      true,
    );
    const underlined = segments
      .filter((segment) => segment.underline)
      .map((segment) => segment.text)
      .join("");
    expect(underlined).toBe("56");
  });

  it("highlights karaoke templates only when the line is a template", () => {
    const text = "!dur! $syl";
    expect(
      tagHighlightSegments(text, "", false, true, true).map(
        ({ text, category }) => [text, category],
      ),
    ).toEqual([
      ["!dur!", "karaokeTemplate"],
      [" ", "text"],
      ["$syl", "karaokeVariable"],
    ]);
    expect(
      tagHighlightSegments(text, "", false, true, false).every(
        (segment) => segment.category === "text",
      ),
    ).toBe(true);
  });

  it("marks unclosed blocks and unknown tags as errors", () => {
    expect(
      tagHighlightSegments("x{\\b1", "", false, true).map(
        ({ text, category }) => [text, category],
      ),
    ).toEqual([
      ["x", "text"],
      ["{\\b1", "error"],
    ]);
    expect(
      tagHighlightSegments("{\\zz5}", "", false, true).map(
        ({ text, category }) => [text, category],
      ),
    ).toEqual([
      ["{", "brace"],
      ["\\", "slash"],
      ["zz", "error"],
      ["5", "param"],
      ["}", "brace"],
    ]);
  });
});
