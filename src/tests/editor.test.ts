import { describe, expect, it } from "vitest";
import { createEmptyScript, createSubtitleItem } from "../utils/ass/ass";
import { applyDrag, clampZoom, computePeaks, fitZoom, formatRulerLabel, rulerStepMs, stepFrame } from "../utils/editor/timeline";
import { commit, createHistory, redo, undo } from "../utils/editor/history";
import {
  duplicateShift,
  insertAfter,
  moveItem,
  mergeMissingStyles,
  plainSubtitleText,
  subtitlesFromClipboard,
  subtitlesToClipboard,
  wrapSelection,
} from "../utils/editor/subtitles";

describe("history", () => {
  it("merges commits that share a key into one undo step", () => {
    let h = createHistory(0);
    h = commit(h, 1, "drag:1");
    h = commit(h, 2, "drag:1");
    h = commit(h, 3, "drag:1");
    expect(h.present).toBe(3);
    expect(undo(h).present).toBe(0);
  });

  it("undoes and redoes, and a new edit clears the redo stack", () => {
    let h = createHistory("a");
    h = commit(h, "b");
    h = commit(h, "c");
    h = undo(undo(h));
    expect(h.present).toBe("a");
    expect(redo(h).present).toBe("b");
    expect(commit(h, "x").future).toEqual([]);
  });

  it("ignores undo and redo when there is nothing to step through", () => {
    const h = createHistory("a");
    expect(undo(h)).toBe(h);
    expect(redo(h)).toBe(h);
  });
});

describe("duplicateShift", () => {
  it("copies the selection after itself, shifted by the selection span", () => {
    const a = createSubtitleItem({ id: "a", start: 0, end: 1000 });
    const b = createSubtitleItem({ id: "b", start: 1500, end: 2000 });
    const c = createSubtitleItem({ id: "c", start: 3000, end: 4000 });
    const result = duplicateShift([a, b, c], new Set(["a", "b"]));
    expect(result.events.map((e) => [e.start, e.end])).toEqual([
      [0, 1000],
      [1500, 2000],
      [2000, 3000],
      [3500, 4000],
      [3000, 4000],
    ]);
    expect(result.ids).toHaveLength(2);
  });
});

describe("applyDrag", () => {
  it("keeps the length and stays inside the timeline when moving", () => {
    expect(applyDrag({ start: 1000, end: 3000 }, "move", -5000, 10000)).toEqual({ start: 0, end: 2000 });
    expect(applyDrag({ start: 8000, end: 9000 }, "move", 5000, 10000)).toEqual({ start: 9000, end: 10000 });
  });

  it("does not let the start cross the end, or the end cross the start", () => {
    expect(applyDrag({ start: 1000, end: 2000 }, "start", 5000, 10000)).toEqual({ start: 1990, end: 2000 });
    expect(applyDrag({ start: 1000, end: 2000 }, "end", -5000, 10000)).toEqual({ start: 1000, end: 1010 });
  });
});

describe("stepFrame", () => {
  it("moves to the neighbouring frame boundary in both directions", () => {
    expect(stepFrame(1000, 25, 1)).toBe(1040);
    expect(stepFrame(1000, 25, -1)).toBe(960);
  });

  it("snaps from mid-frame to the adjacent boundary", () => {
    expect(stepFrame(1030, 25, 1)).toBe(1040);
    expect(stepFrame(1030, 25, -1)).toBe(1000);
  });

  it("never goes below zero", () => {
    expect(stepFrame(0, 23.976, -1)).toBe(0);
  });
});

describe("zoom floor", () => {
  it("fits the whole timeline to the viewport at the lowest zoom", () => {
    // 10 s in a 500 px viewport is 50 px per second.
    expect(fitZoom(500, 10_000)).toBe(50);
    expect(clampZoom(20, fitZoom(500, 10_000))).toBe(50);
  });

  it("falls back to the global limits when the size is unknown", () => {
    expect(fitZoom(0, 10_000)).toBe(10);
    expect(fitZoom(500, 0)).toBe(10);
  });
});

describe("ruler", () => {
  it("picks a step that keeps labels at least 80 px apart", () => {
    const step = rulerStepMs(60);
    expect((step / 1000) * 60).toBeGreaterThanOrEqual(80);
    expect(rulerStepMs(400)).toBeLessThan(rulerStepMs(10));
  });

  it("formats labels with tenths only for sub-second steps", () => {
    expect(formatRulerLabel(65_000, 5_000)).toBe("1:05");
    expect(formatRulerLabel(3_600_000 + 2_000, 1_000)).toBe("1:00:02");
    expect(formatRulerLabel(1_500, 100)).toBe("0:01.5");
  });
});

describe("computePeaks", () => {
  it("takes the loudest sample per window across channels", () => {
    const left = [0.1, -0.5, 0.2, 0.0];
    const right = [0.0, 0.0, -0.9, 0.3];
    expect(Array.from(computePeaks([left, right], 4, 2))).toEqual([0.5, 0.9].map((v) => Math.fround(v)));
  });
});

describe("moveItem and insertAfter", () => {
  it("reorders without changing the other items", () => {
    expect(moveItem(["a", "b", "c", "d"], 0, 2)).toEqual(["b", "c", "a", "d"]);
    expect(moveItem(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
  });

  it("inserts after the given id, or appends when it is missing", () => {
    const item = (id: string) => createSubtitleItem({ start: 0, end: 1, text: id, id });
    const [a, b, x] = ["a", "b", "x"].map(item);
    expect(insertAfter([a, b], "a", [x]).map((i) => i.id)).toEqual(["a", "x", "b"]);
    expect(insertAfter([a, b], null, [x]).map((i) => i.id)).toEqual(["a", "b", "x"]);
  });
});

describe("clipboard", () => {
  it("round-trips subtitles through .ass text and keeps their timing and text", () => {
    const script = createEmptyScript();
    const items = [
      createSubtitleItem({ start: 1000, end: 2500, text: "Hello, {\\b1}world{\\b0}\\NLine two" }),
    ];
    const parsed = subtitlesFromClipboard(subtitlesToClipboard(items, script));
    expect(parsed.events).toHaveLength(1);
    expect(parsed.events[0]).toMatchObject({ start: 1000, end: 2500, text: items[0].text });
  });

  it("returns no events for text that is not .ass subtitles", () => {
    expect(subtitlesFromClipboard("just some words").events).toHaveLength(0);
  });

  it("adds only styles that are not already defined", () => {
    const existing = [{ Name: "Default" }];
    const incoming = [{ Name: "Default" }, { Name: "Title" }];
    expect(mergeMissingStyles(existing, incoming).map((s) => s.Name)).toEqual(["Default", "Title"]);
  });
});

describe("text helpers", () => {
  it("wraps the selection in tags and moves the selection onto the wrapped text", () => {
    expect(wrapSelection("hi there", 3, 8, "{\\b1}", "{\\b0}")).toEqual({
      text: "hi {\\b1}there{\\b0}",
      start: 3 + 5,
      end: 8 + 5,
    });
  });

  it("strips override tags and line breaks for list previews", () => {
    expect(plainSubtitleText("{\\an8}Hello\\Nworld")).toBe("Hello world");
  });
});
