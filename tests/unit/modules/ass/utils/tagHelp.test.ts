import { describe, expect, it } from "vitest";
import { tagHelpAt, tagSuggestionsAt } from "@/modules/ass/utils/tagHelp";
import { tagHighlightSegments } from "@/modules/ass/utils/tagHighlight";

describe("ASS tag assistance", () => {
  it("suggests tags that match the name typed after a backslash inside a block", () => {
    const all = tagSuggestionsAt("{\\", 2);
    expect(all?.start).toBe(1);
    expect(all?.items.map((item) => item.label)).toContain("\\b");
    expect(
      tagSuggestionsAt("{\\po}", 4)?.items.map((item) => item.insert),
    ).toEqual(["\\pos"]);
    expect(tagSuggestionsAt("{\\pos}", 5)).toBeNull();
    expect(tagSuggestionsAt("{\\pos(", 6)).toBeNull();
    expect(tagSuggestionsAt("text \\po", 8)).toBeNull();
  });

  it("suggests line break escapes for a backslash in subtitle text", () => {
    expect(
      tagSuggestionsAt("hello\\", 6)?.items.map((item) => item.label),
    ).toEqual(["\\N", "\\n", "\\h"]);
    expect(tagSuggestionsAt("hello\\N", 7)).toBeNull();
    expect(
      tagSuggestionsAt("{\\b1}hi\\", 8)?.items.map((item) => item.label),
    ).toEqual(["\\N", "\\n", "\\h"]);
  });

  it("suggests drawing commands only while drawing mode is on", () => {
    const drawing = "{\\p1}m 0 0 l";
    expect(tagSuggestionsAt(drawing, drawing.length)).toEqual({
      start: drawing.length - 1,
      items: [expect.objectContaining({ label: "l", insert: "l " })],
    });
    expect(tagSuggestionsAt("{\\p1}m 0 0 ", 11)).toBeNull();
    expect(tagSuggestionsAt("{\\p1}m 0 0 b", 12)?.items).toHaveLength(1);
    const closed = "{\\p1}m 0 0{\\p0}l";
    expect(tagSuggestionsAt(closed, closed.length)).toBeNull();
    expect(tagSuggestionsAt("plain l", 7)).toBeNull();
  });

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

  it("highlights \\N, \\n and \\h outside override blocks as line breaks", () => {
    const segments = tagHighlightSegments("a\\Nb\\nc\\hd", "", false, true);
    const breaks = segments
      .filter((segment) => segment.category === "linebreak")
      .map((segment) => segment.text);
    expect(breaks).toEqual(["\\N", "\\n", "\\h"]);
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
