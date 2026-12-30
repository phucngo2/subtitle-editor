import { describe, expect, it } from "vitest";
import type { SubtitleItem } from "@/modules/ass/utils/types";
import {
  acceptGroup,
  adjustHighlight,
  applyKanji,
  createKanjiState,
  destinationTokens,
  kanjiProgress,
  linesForStyle,
  sourceSyllables,
  undoGroup,
  autoMatchKaraoke,
  groupTexts,
  suggestHighlight,
} from "@/modules/karaoke/utils/kanjiTimer";

describe("kanjiTimer", () => {
  it("uses karaoke syllables from the source and one syllable for plain text", () => {
    expect(sourceSyllables("{\\k50}ka{\\k30}na", 0).map((s) => s.cs)).toEqual([
      50, 30,
    ]);
    expect(sourceSyllables("kana", 2000)).toEqual([{ cs: 200, text: "kana" }]);
  });

  it("writes \\k tags before each group and keeps override blocks", () => {
    const source = sourceSyllables("{\\k10}a{\\k20}b", 0);
    let state = createKanjiState(source, "{\\i1}漢\\N字{\\i0}");
    state = adjustHighlight(state, "destination", 1);
    state = acceptGroup(state);
    expect(kanjiProgress(state).complete).toBe(false);
    state = acceptGroup(state);
    expect(kanjiProgress(state).complete).toBe(true);
    expect(applyKanji(state)).toBe("{\\i1}{\\k10}漢\\N{\\k20}字{\\i0}");
  });

  it("restores the previous highlight when undoing a group", () => {
    let state = createKanjiState(
      sourceSyllables("{\\k10}a{\\k20}b", 0),
      "漢字",
    );
    state = adjustHighlight(state, "source", 1);
    state = acceptGroup(state);
    const undone = undoGroup(state);
    expect(undone.groups).toEqual([]);
    expect(undone.srcLen).toBe(2);
    expect(undone.dstLen).toBe(1);
  });

  it("keeps highlight lengths within the unused part of each line", () => {
    const state = createKanjiState(sourceSyllables("{\\k10}a", 0), "漢字");
    expect(adjustHighlight(state, "source", -1).srcLen).toBe(1);
    expect(adjustHighlight(state, "source", 1).srcLen).toBe(1);
    expect(adjustHighlight(state, "destination", 1).dstLen).toBe(2);
  });

  it("does not accept a group once the destination is fully timed", () => {
    let state = createKanjiState(sourceSyllables("{\\k10}a{\\k20}b", 0), "漢");
    state = acceptGroup(state);
    expect(acceptGroup(state)).toBe(state);
  });

  it("drops tags from the first karaoke tag onward inside an override block", () => {
    const tokens = destinationTokens("{\\i1\\k10\\b1}漢{\\k5\\i0}字");
    expect(tokens.map((token) => token.raw)).toEqual(["{\\i1}", "漢", "字"]);
  });

  it("only pairs lines of the chosen style, in start-time order", () => {
    const events = [
      { id: "b", style: "Kana", start: 2000, end: 3000, comment: false },
      { id: "c", style: "Kanji", start: 0, end: 1000, comment: false },
      { id: "a", style: "Kana", start: 0, end: 1000, comment: false },
      { id: "d", style: "Kana", start: 4000, end: 5000, comment: true },
    ] as SubtitleItem[];
    expect(linesForStyle(events, "Kana").map((e) => e.id)).toEqual(["a", "b"]);
  });
});

describe("Kanji Timer suggestions and matching", () => {
  it("matches romanized kana against the destination", () => {
    expect(autoMatchKaraoke(["ka"], "か")).toEqual({
      sourceLength: 1,
      destinationLength: 1,
    });
  });

  it("suggests nothing when there are no source syllables", () => {
    expect(autoMatchKaraoke([], "漢")).toEqual({
      sourceLength: 0,
      destinationLength: 0,
    });
  });

  it("clamps the suggested highlight to the remaining counts", () => {
    const linked = acceptGroup({
      ...createKanjiState(sourceSyllables("{\\k10}か{\\k10}な", 0), "漢字"),
      srcLen: 1,
      dstLen: 1,
    });
    const suggested = suggestHighlight(linked);
    expect(suggested.srcLen).toBe(1);
    expect(suggested.dstLen).toBe(1);
  });

  it("returns the source and destination text of each group", () => {
    const linked = acceptGroup({
      ...createKanjiState(sourceSyllables("{\\k10}か{\\k10}な", 0), "漢字"),
      srcLen: 1,
      dstLen: 1,
    });
    expect(groupTexts(linked)).toEqual([{ source: "か", destination: "漢" }]);
  });
});
