import { describe, expect, it } from "vitest";
import {
  buildKaraokeText,
  splitKaraokeSyllables,
  stripKaraokeTags,
  syllableDurationsMs,
} from "../../utils/editor/karaoke";

describe("karaoke", () => {
  it("splits words into syllables and keeps override tags with their word", () => {
    expect(splitKaraokeSyllables("Hello {\\b1}big{\\b0}\\Nworld")).toEqual({
      syllables: [
        { lead: "", word: "Hello" },
        { lead: " {\\b1}", word: "big{\\b0}" },
        { lead: "\\N", word: "world" },
      ],
      trailing: "",
    });
  });

  it("keeps trailing separators and ignores existing karaoke tags", () => {
    const split = splitKaraokeSyllables("{\\k20}Hi {\\kf5}there ");
    expect(split.syllables).toEqual([
      { lead: "", word: "Hi" },
      { lead: " ", word: "there" },
    ]);
    expect(split.trailing).toBe(" ");
    expect(stripKaraokeTags("{\\k20}{\\b1}x")).toBe("{\\b1}x");
  });

  it("builds one tag per syllable with durations in centiseconds", () => {
    const split = splitKaraokeSyllables("Hello world");
    expect(buildKaraokeText(split, [250, 1000], "k")).toBe(
      "{\\k25}Hello {\\k100}world",
    );
    expect(buildKaraokeText(split, [0, 0], "kf")).toBe(
      "{\\kf0}Hello {\\kf0}world",
    );
  });

  it("measures each syllable from the previous mark, starting at the line start", () => {
    expect(syllableDurationsMs(1000, [1500, 2200, 2300])).toEqual([
      500, 700, 100,
    ]);
  });
});
