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
        .filter((segment) => segment.tag)
        .map((segment) => segment.text)
        .join(""),
    ).toBe("\\b\\t\\fs");
    expect(
      segments.some(
        (segment) => segment.text === "fs" && segment.match && segment.tag,
      ),
    ).toBe(true);
  });
});
