import { describe, expect, it } from "vitest";
import {
  displayToRawOffset,
  furiganaAt,
  karaskelSyllables,
  parseKaraoke,
  setFurigana,
} from "@/modules/karaoke/utils/karaoke";

describe("setFurigana", () => {
  it("turns a plain line into karaoke around the selection", () => {
    // 今日は晴れです: select 晴れ (characters 3 to 5) on a 2 second line.
    expect(setFurigana("今日は晴れです", 3, 5, "はれ", 2000)).toEqual({
      text: "{\\k86}今日は{\\k57}晴れ|はれ{\\k57}です",
      converted: true,
    });
  });

  it("joins the selected syllables, keeping their total time", () => {
    const text = "{\\k20}明{\\k30}日{\\k10}は";
    // From the start of 明 to the end of 日; a selection that starts inside a tag snaps out of it.
    expect(setFurigana(text, 6, 14, "あした", 600)?.text).toBe(
      "{\\k50}明日|あした{\\k10}は",
    );
    expect(setFurigana(text, 0, 14, "あした", 600)?.text).toBe(
      "{\\k50}明日|あした{\\k10}は",
    );
  });

  it("replaces or removes an existing reading", () => {
    const text = "{\\k50}明日|あした{\\k10}は";
    expect(setFurigana(text, 6, 8, "あす", 600)?.text).toBe(
      "{\\k50}明日|あす{\\k10}は",
    );
    expect(setFurigana(text, 6, 8, "", 600)?.text).toBe("{\\k50}明日{\\k10}は");
  });

  it("keeps the space after a word with that word", () => {
    expect(setFurigana("zutto egaiteta", 0, 5, "ずっと", 1400)?.text).toBe(
      "{\\k50}zutto|ずっと {\\k90}egaiteta",
    );
  });

  it("produces furigana that the templater reads", () => {
    const result = setFurigana("今日は晴れです", 3, 5, "はれ", 2000)!;
    const { furigana } = karaskelSyllables(parseKaraoke(result.text));
    expect(furigana).toMatchObject([{ syllable: 1, text: "はれ" }]);
  });

  it("ignores selections without visible text", () => {
    expect(setFurigana("{\\k10}a", 0, 6, "x", 100)).toBeNull();
    expect(setFurigana("abc", 1, 1, "x", 100)).toBeNull();
  });
});

describe("furigana lookup", () => {
  it("finds the reading under the cursor", () => {
    const text = "{\\k50}明日|あした{\\k10}は";
    expect(furiganaAt(text, 7)).toEqual({
      start: 6,
      end: 8,
      reading: "あした",
    });
    expect(furiganaAt(text, 20)).toBeNull();
    expect(furiganaAt("plain", 2)).toBeNull();
  });

  it("maps editor offsets past line breaks to ASS offsets", () => {
    // The editor shows a\Nb as "a", newline, "b".
    expect(displayToRawOffset("a\\Nb", 2)).toBe(3);
    expect(displayToRawOffset("a\\Nb", 1)).toBe(1);
  });
});
