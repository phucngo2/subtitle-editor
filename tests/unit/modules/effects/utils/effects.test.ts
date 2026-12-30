import { describe, expect, it } from "vitest";
import { createSubtitleItem } from "@/modules/ass/utils/ass";
import {
  applyEffectEdits,
  effectField,
  setFadeTag,
  setMoveTag,
} from "@/modules/effects/utils/effects";

describe("effect fields", () => {
  it("builds the ASS Effect value for each effect", () => {
    expect(effectField({ kind: "none" })).toBe("");
    expect(
      effectField({ kind: "banner", delayMs: 30, leftToRight: true }),
    ).toBe("Banner;30;1");
    expect(effectField({ kind: "scroll up", y1: 0, y2: 300, delayMs: 5 })).toBe(
      "scroll up;0;300;5",
    );
  });
});

describe("fade and move tags", () => {
  it("replaces an existing fade and removes it when both values are zero", () => {
    expect(setFadeTag("{\\fad(10,20)}Hi", 300, 400)).toBe("{\\fad(300,400)}Hi");
    expect(setFadeTag("{\\fad(10,20)}Hi", 0, 0)).toBe("Hi");
  });

  it("sets and removes a move tag", () => {
    expect(setMoveTag("Hi", { x1: 0, y1: 0, x2: 100, y2: 50 })).toBe(
      "{\\move(0,0,100,50)}Hi",
    );
    expect(setMoveTag("{\\move(1,1,2,2)}Hi", null)).toBe("Hi");
  });

  it("applies effect edits only to the subtitles in scope", () => {
    const a = createSubtitleItem({ id: "a", text: "A", start: 0, end: 1000 });
    const b = createSubtitleItem({ id: "b", text: "B", start: 0, end: 1000 });
    const [first, second] = applyEffectEdits([a, b], new Set(["a"]), {
      effect: { kind: "banner", delayMs: 0, leftToRight: false },
    });
    expect(first.effect).toBe("Banner;0;0");
    expect(second.effect).toBe(b.effect);
  });
});
