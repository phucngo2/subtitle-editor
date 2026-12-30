import { describe, expect, it } from "vitest";
import {
  applyTapMarks,
  createKaraoke,
  fitKaraoke,
  hasKaraoke,
  inlineFxOf,
  joinRange,
  joinSyllables,
  karaskelSyllables,
  parseKaraoke,
  serializeKaraoke,
  setInlineFx,
  setKaraokeTag,
  setSyllableBoundary,
  splitRomaji,
  splitSyllable,
  splitWords,
  stripKaraoke,
  syllableTimes,
} from "@/modules/karaoke/utils/karaoke";
import { subtitlesFromPlainText } from "@/modules/subtitles/utils/subtitles";

// The inline-fx example from Aegisub's documentation.
const INLINE_FX_LINE =
  "{\\k40}zu{\\k20}t{\\k42}to {\\k32\\-paint}e{\\k17}ga{\\k45}i{\\k32}te{\\k26}ta {\\k24\\-cloud}yu{\\k55}me";

describe("karaoke parsing", () => {
  it("round-trips a timed line and keeps the prefix and inner tags", () => {
    const text = "{\\an8}{\\k10}A{\\i1}b{\\kf20\\1c&HFF&}C{\\ko5}D";
    const line = parseKaraoke(text);
    expect(line.prefix).toBe("{\\an8}");
    expect(line.syllables).toEqual([
      { duration: 10, tag: "k", tags: "", text: "A{\\i1}b" },
      { duration: 20, tag: "kf", tags: "\\1c&HFF&", text: "C" },
      { duration: 5, tag: "ko", tags: "", text: "D" },
    ]);
    expect(serializeKaraoke(line)).toBe(text);
    expect(hasKaraoke(text)).toBe(true);
    expect(hasKaraoke("{\\kurwa}plain")).toBe(false);
  });

  it("reads \\K as \\kf and gives syllable times in milliseconds", () => {
    const line = parseKaraoke("{\\K15}a{\\k25}b");
    expect(line.syllables[0].tag).toBe("kf");
    expect(syllableTimes(line)).toEqual([
      { start: 0, end: 150 },
      { start: 150, end: 400 },
    ]);
  });

  it("assigns inline-fx to following syllables until the next one", () => {
    expect(inlineFxOf(parseKaraoke(INLINE_FX_LINE))).toEqual([
      "",
      "",
      "",
      "paint",
      "paint",
      "paint",
      "paint",
      "paint",
      "cloud",
      "cloud",
    ]);
  });
});

describe("karaoke splitting", () => {
  it("splits romaji into morae, including n and doubled consonants", () => {
    expect(splitRomaji("zutto")).toEqual(["zu", "t", "to"]);
    expect(splitRomaji("konnichiwa")).toEqual(["ko", "n", "ni", "chi", "wa"]);
    expect(splitRomaji("Kyou,")).toEqual(["Kyo", "u,"]);
    expect(splitRomaji("明日")).toEqual(["明", "日"]);
  });

  it("creates equal syllables over the line and keeps spaces with the syllable before", () => {
    const line = createKaraoke("{\\an8}zutto egaite", "romaji", 1000);
    expect(serializeKaraoke(line)).toBe(
      "{\\an8}{\\k15}zu{\\k15}t{\\k14}to {\\k14}e{\\k14}ga{\\k14}i{\\k14}te",
    );
    expect(
      createKaraoke("Hello  world", "words", 500).syllables.map((s) => s.text),
    ).toEqual(["Hello  ", "world"]);
  });

  it("splits and joins syllables, sharing the duration", () => {
    const line = parseKaraoke("{\\k40}ab{\\i1}cd{\\k10\\-x}e");
    const split = splitSyllable(line, 0, 2);
    expect(serializeKaraoke(split)).toBe(
      "{\\k20}ab{\\i1}{\\k20}cd{\\k10\\-x}e",
    );
    expect(serializeKaraoke(joinSyllables(split, 1))).toBe(
      "{\\k20}ab{\\i1}{\\k30}cd{\\-x}e",
    );
    expect(splitSyllable(line, 0, 0)).toBe(line);
  });

  it("strips karaoke and inline-fx tags but keeps other tags", () => {
    expect(stripKaraoke("{\\an8\\k10}A{\\k20\\-x}B{\\i1}C")).toBe(
      "{\\an8}AB{\\i1}C",
    );
  });
});

describe("karaoke retiming", () => {
  const line = parseKaraoke("{\\k10}a{\\k20}b{\\k30}c");

  it("moves a boundary within its neighbours and keeps the total", () => {
    expect(
      setSyllableBoundary(line, 0, 25).syllables.map((s) => s.duration),
    ).toEqual([25, 5, 30]);
    expect(
      setSyllableBoundary(line, 1, 100).syllables.map((s) => s.duration),
    ).toEqual([10, 50, 0]);
    expect(
      setSyllableBoundary(line, 1, 0).syllables.map((s) => s.duration),
    ).toEqual([10, 0, 50]);
  });

  it("fits durations to a new total, keeping proportions", () => {
    const fitted = fitKaraoke(line, 120).syllables.map((s) => s.duration);
    expect(fitted).toEqual([20, 40, 60]);
    expect(
      fitKaraoke(line, 7).syllables.reduce((sum, s) => sum + s.duration, 0),
    ).toBe(7);
  });

  it("changes the tag type and edits inline-fx", () => {
    expect(serializeKaraoke(setKaraokeTag(line, "kf"))).toBe(
      "{\\kf10}a{\\kf20}b{\\kf30}c",
    );
    const fx = setInlineFx(line, 1, "paint");
    expect(serializeKaraoke(fx)).toBe("{\\k10}a{\\k20\\-paint}b{\\k30}c");
    expect(serializeKaraoke(setInlineFx(fx, 1, ""))).toBe(
      serializeKaraoke(line),
    );
  });
});

describe("furigana and multi-highlight", () => {
  it("joins # syllables and collects furigana, like the Aegisub example", () => {
    const line = parseKaraoke(
      "{\\k5}明日|あ{\\k10}#|し{\\k5}#|た{\\k10}ま{\\k10}会|<あ{\\k4}う",
    );
    const { syllables, furigana } = karaskelSyllables(line);
    expect(syllables.map((s) => [s.text, s.kdur, s.highlights.length])).toEqual(
      [
        ["明日", 20, 3],
        ["ま", 10, 1],
        ["会", 10, 1],
        ["う", 4, 1],
      ],
    );
    expect(
      furigana.map((f) => [f.syllable, f.text, f.kdur, f.groupBreak]),
    ).toEqual([
      [0, "あ", 5, ""],
      [0, "し", 10, ""],
      [0, "た", 5, ""],
      [2, "あ", 10, "<"],
    ]);
    expect(syllables[0]).toMatchObject({ start: 0, end: 200 });
  });
});

describe("pasting lyrics", () => {
  it("creates one line per non-empty text line at 0:00", () => {
    const lines = subtitlesFromPlainText(
      "  first line \r\n\n second\n",
      "Song",
    );
    expect(
      lines.map((line) => [line.text, line.start, line.end, line.style]),
    ).toEqual([
      ["first line", 0, 0, "Song"],
      ["second", 0, 0, "Song"],
    ]);
  });
});

describe("Aegisub karaoke bar helpers", () => {
  it("joins a range of syllables", () => {
    const line = parseKaraoke("{\\k10}a{\\k20}b{\\k30}c{\\k40}d");
    expect(serializeKaraoke(joinRange(line, 2, 1))).toBe(
      "{\\k10}a{\\k50}bc{\\k40}d",
    );
  });

  it("splits at spaces sharing the time by length, like Aegisub", () => {
    expect(
      serializeKaraoke(
        createKaraoke("zutto egaiteta yume", "words", 2000, true),
      ),
    ).toBe("{\\k63}zutto {\\k95}egaiteta {\\k42}yume");
  });
});

describe("tap timing", () => {
  const line = parseKaraoke("{\\k0}a{\\k0}b{\\k0}c{\\k0}d");
  const durations = (ends: number[], lineMs = 2000) =>
    applyTapMarks(line, ends, lineMs).syllables.map((syl) => syl.duration);

  it("times each marked syllable and shares the rest equally", () => {
    expect(durations([300, 800])).toEqual([30, 50, 60, 60]);
  });

  it("runs the last marked syllable to the line end and clamps bad marks", () => {
    expect(durations([300, 800, 1200, 1500])).toEqual([30, 50, 40, 80]);
    expect(durations([500, 400, 9000])).toEqual([50, 0, 150, 0]);
  });
});

describe("word splitting", () => {
  it("splits text without spaces into words and keeps punctuation with them", () => {
    const words = splitWords("今日は晴れです。");
    expect(words.join("")).toBe("今日は晴れです。");
    expect(words.length).toBeGreaterThan(1);
    expect(words[words.length - 1].endsWith("。")).toBe(true);
  });

  it("keeps spaced words whole with their punctuation", () => {
    expect(
      createKaraoke("Hello, world!", "words", 1000).syllables.map(
        (s) => s.text,
      ),
    ).toEqual(["Hello, ", "world!"]);
  });
});
