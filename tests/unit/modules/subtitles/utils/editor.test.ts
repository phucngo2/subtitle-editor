import {
  addOverrideTag,
  listOverrideTags,
  removeOverrideTag,
} from "@/modules/tools/utils/tags";
import { describe, expect, it } from "vitest";
import { createEmptyScript, createSubtitleItem } from "@/modules/ass/utils/ass";
import {
  applyDrag,
  clampScrollLeft,
  clampZoom,
  computePeaks,
  edgeScrollSpeed,
  fitPeaksToDuration,
  fitZoom,
  formatRulerLabel,
  quantizeRange,
  rulerMinorStepMs,
  rulerStepMs,
  scrubTimeMs,
  snapRange,
  stepFrame,
} from "@/modules/timeline/utils/timeline";
import {
  commit,
  createHistory,
  redo,
  undo,
} from "@/modules/subtitles/utils/history";
import { getVideoViewport } from "@/modules/media/utils/media";
import {
  createPrecedingSubtitle,
  duplicateShift,
  findBoundary,
  pasteOverSubtitles,
  createFollowingSubtitle,
  inheritedFields,
  insertAfter,
  insertBefore,
  joinSubtitles,
  moveItem,
  cpsLevel,
  longestLineLength,
  mergeMissingStyles,
  overlappingSubtitleIds,
  plainSubtitleText,
  selectSubtitleRange,
  setSubtitleStyle,
  subtitleCharsPerSecond,
  subtitlesFromClipboard,
  subtitlesToClipboard,
  shiftSubtitles,
  splitSubtitle,
  wrapSelection,
  sortByStart,
  toggleComment,
  applyLeadInOut,
  nudgeFrame,
  colorTags,
  applyGaps,
  swapSubtitleContent,
} from "@/modules/subtitles/utils/subtitles";
import {
  countMatches,
  findNextMatchId,
  highlightSegments,
  replaceInSubtitles,
} from "@/modules/tools/utils/findReplace";
import { scopeIds } from "@/helpers/scope";

describe("video subtitle viewport", () => {
  it("fits wide and portrait videos without drawing subtitles in letterbox bars", () => {
    expect(getVideoViewport(800, 600, 1920, 1080)).toEqual({
      width: 800,
      height: 450,
      left: 0,
      top: 75,
    });
    expect(getVideoViewport(800, 600, 1080, 1920)).toEqual({
      width: 337.5,
      height: 600,
      left: 231.25,
      top: 0,
    });
    expect(getVideoViewport(640, 360, 1920, 1080)).toEqual({
      width: 640,
      height: 360,
      left: 0,
      top: 0,
    });
  });

  it("waits for loaded metadata and a visible viewport", () => {
    expect(getVideoViewport(800, 600, 0, 0)).toBeNull();
    expect(getVideoViewport(0, 0, 1920, 1080)).toBeNull();
  });
});

describe("subtitle selection", () => {
  const events = ["a", "b", "c", "d", "e"].map((id, index) =>
    createSubtitleItem({
      id,
      start: index * 1000,
      end: index * 1000 + 500,
      text: id,
    }),
  );

  it("selects contiguous ranges in either direction with the endpoint active", () => {
    expect(selectSubtitleRange(events, "b", "d")).toEqual(["b", "c", "d"]);
    expect(selectSubtitleRange(events, "d", "b")).toEqual(["d", "c", "b"]);
    expect(selectSubtitleRange(events, "c", "c")).toEqual(["c"]);
    expect(selectSubtitleRange(events, "removed-anchor", "b")).toEqual(["b"]);
  });

  it("adds a range without duplicates and shrinks back to the original selection", () => {
    const original = ["a", "c", "e"];
    expect(selectSubtitleRange(events, "b", "d", original)).toEqual([
      "a",
      "e",
      "b",
      "c",
      "d",
    ]);
    expect(selectSubtitleRange(events, "b", "b", original)).toEqual([
      "a",
      "c",
      "e",
      "b",
    ]);
    expect(original).toEqual(["a", "c", "e"]);
  });

  it("changes styles for only selected subtitles in one undo step without changing text or timing", () => {
    const changed = setSubtitleStyle(events, new Set(["b", "d"]), "Title");
    expect(changed.map((event) => event.style)).toEqual([
      "Default",
      "Title",
      "Default",
      "Title",
      "Default",
    ]);
    expect(changed[0]).toBe(events[0]);
    expect(changed[1]).toEqual({ ...events[1], style: "Title" });
    expect(changed[3]).toEqual({ ...events[3], style: "Title" });
    const history = commit(createHistory(events), changed);
    expect(undo(history).present).toEqual(events);
    expect(redo(undo(history)).present).toEqual(changed);
  });
});

describe("overlapping subtitles", () => {
  const span = (id: string, start: number, end: number) =>
    createSubtitleItem({ id, start, end, text: id });

  it("finds unselected subtitles that overlap any selected one in time", () => {
    const events = [
      span("a", 0, 1000),
      span("b", 900, 1500),
      span("c", 1500, 2000),
      span("d", 2500, 3000),
      span("e", 2800, 2900),
    ];
    expect([...overlappingSubtitleIds(events, new Set(["a"]))]).toEqual(["b"]);
    expect(
      [...overlappingSubtitleIds(events, new Set(["a", "d"]))].sort(),
    ).toEqual(["b", "e"]);
  });

  it("treats touching ends as non-overlapping and never lists selected rows", () => {
    const events = [span("a", 0, 1000), span("b", 1000, 2000)];
    expect(overlappingSubtitleIds(events, new Set(["a"])).size).toBe(0);
    expect(overlappingSubtitleIds(events, new Set(["a", "b"])).size).toBe(0);
  });

  it("returns nothing when no subtitle is selected", () => {
    const events = [span("a", 0, 1000), span("b", 500, 1500)];
    expect(overlappingSubtitleIds(events, new Set()).size).toBe(0);
  });
});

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

describe("duplicateShift backward", () => {
  it("places copies before the selection, shifted back by the span", () => {
    const a = createSubtitleItem({ id: "a", start: 2000, end: 3000 });
    const b = createSubtitleItem({ id: "b", start: 3500, end: 4000 });
    const result = duplicateShift([a, b], new Set(["a", "b"]), -1);
    expect(result.events.map((e) => [e.start, e.end])).toEqual([
      [0, 1000],
      [1500, 2000],
      [2000, 3000],
      [3500, 4000],
    ]);
    expect(result.ids).toHaveLength(2);
  });

  it("clamps the shift so copies never start before 0 ms", () => {
    const a = createSubtitleItem({ id: "a", start: 500, end: 1500 });
    const result = duplicateShift([a], new Set(["a"]), -1);
    expect(result.events.map((e) => [e.start, e.end])).toEqual([
      [0, 1000],
      [500, 1500],
    ]);
  });
});

describe("pasteOverSubtitles", () => {
  it("keeps times and takes text and style from the source lines in order", () => {
    const a = createSubtitleItem({
      id: "a",
      start: 0,
      end: 1000,
      text: "old a",
      style: "Default",
    });
    const b = createSubtitleItem({
      id: "b",
      start: 2000,
      end: 3000,
      text: "old b",
      style: "Default",
    });
    const src1 = createSubtitleItem({
      id: "s1",
      start: 9000,
      end: 9500,
      text: "new 1",
      style: "Top",
    });
    const src2 = createSubtitleItem({
      id: "s2",
      start: 9600,
      end: 9900,
      text: "new 2",
      style: "Bottom",
    });
    const result = pasteOverSubtitles([a, b], new Set(["a", "b"]), [
      src1,
      src2,
    ]);
    expect(result.map((e) => [e.start, e.end, e.text, e.style])).toEqual([
      [0, 1000, "new 1", "Top"],
      [2000, 3000, "new 2", "Bottom"],
    ]);
  });

  it("ignores extra source lines and leaves unselected lines alone", () => {
    const a = createSubtitleItem({ id: "a", start: 0, end: 1000, text: "old" });
    const b = createSubtitleItem({
      id: "b",
      start: 2000,
      end: 3000,
      text: "keep",
    });
    const src1 = createSubtitleItem({
      id: "s1",
      start: 0,
      end: 1000,
      text: "new",
    });
    const src2 = createSubtitleItem({
      id: "s2",
      start: 0,
      end: 1000,
      text: "extra",
    });
    const result = pasteOverSubtitles([a, b], new Set(["a"]), [src1, src2]);
    expect(result.map((e) => e.text)).toEqual(["new", "keep"]);
  });
});

describe("applyDrag", () => {
  it("keeps the length and stays inside the timeline when moving", () => {
    expect(applyDrag({ start: 1000, end: 3000 }, "move", -5000, 10000)).toEqual(
      { start: 0, end: 2000 },
    );
    expect(applyDrag({ start: 8000, end: 9000 }, "move", 5000, 10000)).toEqual({
      start: 9000,
      end: 10000,
    });
  });

  it("does not let the start cross the end, or the end cross the start", () => {
    expect(applyDrag({ start: 1000, end: 2000 }, "start", 5000, 10000)).toEqual(
      { start: 1990, end: 2000 },
    );
    expect(applyDrag({ start: 1000, end: 2000 }, "end", -5000, 10000)).toEqual({
      start: 1000,
      end: 1010,
    });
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
  it("adds unlabeled minor ticks only when they keep at least 4 px apart", () => {
    expect(rulerMinorStepMs(1000, 60, 5)).toBe(200);
    expect(rulerMinorStepMs(1000, 10, 5)).toBeNull();
  });

  it("splits each label interval into the chosen number of divisions", () => {
    expect(rulerMinorStepMs(1000, 200, 2)).toBe(500);
    expect(rulerMinorStepMs(1000, 200, 10)).toBe(100);
  });

  it("picks a step that keeps labels at least 80 px apart", () => {
    const step = rulerStepMs(60);
    expect((step / 1000) * 60).toBeGreaterThanOrEqual(80);
    expect(rulerStepMs(400)).toBeLessThan(rulerStepMs(10));
  });

  it("formats labels with milliseconds only for sub-second steps", () => {
    expect(formatRulerLabel(65_000, 5_000)).toBe("1:05");
    expect(formatRulerLabel(3_600_000 + 2_000, 1_000)).toBe("1:00:02");
    expect(formatRulerLabel(1_500, 100)).toBe("0:01.500");
    expect(formatRulerLabel(1_050, 50)).toBe("0:01.050");
  });
});

describe("computePeaks", () => {
  it("takes the loudest sample per window across channels", () => {
    const left = [0.1, -0.5, 0.2, 0.0];
    const right = [0.0, 0.0, -0.9, 0.3];
    expect(Array.from(computePeaks([left, right], 4, 2))).toEqual(
      [0.5, 0.9].map((v) => Math.fround(v)),
    );
  });

  it("keeps window edges exact when the sample rate is not a multiple of the peak rate", () => {
    // 22050 Hz at 100 peaks/s is 220.5 samples per window, so sample 220 belongs to window 0
    // and sample 221 to window 1.
    const samples = new Array(441).fill(0);
    samples[220] = 0.7;
    samples[221] = 0.4;
    expect(Array.from(computePeaks([samples], 22050, 100))).toEqual(
      [0.7, 0.4].map((v) => Math.fround(v)),
    );
  });
});

describe("fitPeaksToDuration", () => {
  it("pads short peaks with silence and cuts long peaks to the media length", () => {
    const peaks = new Float32Array([0.5, 0.6, 0.7, 0.8, 0.9]);
    const padded = fitPeaksToDuration(peaks, 80, 100);
    expect(padded.length).toBe(8);
    expect(Array.from(padded)).toEqual(
      [0.5, 0.6, 0.7, 0.8, 0.9, 0, 0, 0].map((v) => Math.fround(v)),
    );
    expect(fitPeaksToDuration(peaks, 30, 100).length).toBe(3);
  });
});

describe("quantizeRange", () => {
  it("rounds the dragged edges to frame boundaries at 25 fps", () => {
    expect(
      quantizeRange({ start: 1010, end: 2000 }, "start", 25, 10_000),
    ).toEqual({ start: 1000, end: 2000 });
    expect(
      quantizeRange({ start: 1000, end: 2990 }, "end", 25, 10_000),
    ).toEqual({ start: 1000, end: 3000 });
    expect(
      quantizeRange({ start: 1010, end: 2050 }, "move", 25, 10_000),
    ).toEqual({ start: 1000, end: 2040 });
  });

  it("keeps the minimum subtitle length when framing would collapse it", () => {
    expect(
      quantizeRange({ start: 1990, end: 2000 }, "start", 25, 10_000),
    ).toEqual({ start: 1990, end: 2000 });
  });
});

describe("moveItem and insertAfter", () => {
  it("reorders without changing the other items", () => {
    expect(moveItem(["a", "b", "c", "d"], 0, 2)).toEqual(["b", "c", "a", "d"]);
    expect(moveItem(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
  });

  it("inserts after the given id, or appends when it is missing", () => {
    const item = (id: string) =>
      createSubtitleItem({ start: 0, end: 1, text: id, id });
    const [a, b, x] = ["a", "b", "x"].map(item);
    expect(insertAfter([a, b], "a", [x]).map((i) => i.id)).toEqual([
      "a",
      "x",
      "b",
    ]);
    expect(insertAfter([a, b], null, [x]).map((i) => i.id)).toEqual([
      "a",
      "b",
      "x",
    ]);
  });
});

describe("clipboard", () => {
  it("round-trips subtitles through .ass text and keeps their timing and text", () => {
    const script = createEmptyScript();
    const items = [
      createSubtitleItem({
        start: 1000,
        end: 2500,
        text: "Hello, {\\b1}world{\\b0}\\NLine two",
      }),
    ];
    const parsed = subtitlesFromClipboard(subtitlesToClipboard(items, script));
    expect(parsed.events).toHaveLength(1);
    expect(parsed.events[0]).toMatchObject({
      start: 1000,
      end: 2500,
      text: items[0].text,
    });
  });

  it("returns no events for text that is not .ass subtitles", () => {
    expect(subtitlesFromClipboard("just some words").events).toHaveLength(0);
  });

  it("adds only styles that are not already defined", () => {
    const existing = [{ Name: "Default" }];
    const incoming = [{ Name: "Default" }, { Name: "Title" }];
    expect(mergeMissingStyles(existing, incoming).map((s) => s.Name)).toEqual([
      "Default",
      "Title",
    ]);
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

  it("computes characters per second without tags or line breaks", () => {
    const item = createSubtitleItem({
      id: "a",
      start: 0,
      end: 2000,
      text: "{\\an8}Hello\\Nworld",
    });
    expect(subtitleCharsPerSecond(item)).toBe(5);
  });

  it("returns null for zero-length subtitles", () => {
    const item = createSubtitleItem({
      id: "a",
      start: 1000,
      end: 1000,
      text: "Hi",
    });
    expect(subtitleCharsPerSecond(item)).toBeNull();
  });

  it("classifies CPS against the configured thresholds", () => {
    const thresholds = { warning: 10, danger: 20 };
    expect(cpsLevel(null, thresholds)).toBeNull();
    expect(cpsLevel(9, thresholds)).toBeNull();
    expect(cpsLevel(10, thresholds)).toBe("warning");
    expect(cpsLevel(19, thresholds)).toBe("warning");
    expect(cpsLevel(20, thresholds)).toBe("danger");
  });

  it("measures the longest line, ignoring tags and both line break forms", () => {
    expect(longestLineLength("{\\b1}Hi{\\b0}\\NHello there\\nok")).toBe(11);
    expect(longestLineLength("ab\r\ncdef")).toBe(4);
    expect(longestLineLength("")).toBe(0);
  });
});

describe("inheritedFields", () => {
  const source = createSubtitleItem({
    start: 0,
    end: 1000,
    style: "Sign",
    name: "Kim",
    effect: "fx",
  });

  it("copies style, actor and effect only when their settings are on", () => {
    expect(
      inheritedFields(source, "Default", {
        style: true,
        actor: false,
        effect: true,
      }),
    ).toEqual({ style: "Sign", name: "", effect: "fx", layer: 0 });
  });

  it("uses fixed style, actor and layer instead of the source", () => {
    expect(
      inheritedFields(source, "Default", {
        style: true,
        actor: true,
        effect: false,
        fixedStyle: "Main",
        fixedActor: "Narrator",
        fixedLayer: 2,
      }),
    ).toEqual({ style: "Main", name: "Narrator", effect: "", layer: 2 });
  });

  it("falls back to the default style when there is no source", () => {
    expect(
      inheritedFields(null, "Default", {
        style: true,
        actor: true,
        effect: true,
      }),
    ).toEqual({ style: "Default", name: "", effect: "", layer: 0 });
  });
});

describe("createFollowingSubtitle", () => {
  const events = [
    createSubtitleItem({ id: "a", start: 0, end: 1000 }),
    createSubtitleItem({ id: "b", start: 1500, end: 2000 }),
  ];

  it("spans from the active end to the next start", () => {
    const item = createFollowingSubtitle(events, "a", "Default", 5000);
    expect([item?.start, item?.end]).toEqual([1000, 1500]);
  });

  it("uses a fallback duration after the last subtitle", () => {
    const item = createFollowingSubtitle(events, "b", "Default", 5000);
    expect([item?.start, item?.end]).toEqual([2000, 7000]);
  });

  it("returns null for an unknown id", () => {
    expect(
      createFollowingSubtitle(events, "missing", "Default", 5000),
    ).toBeNull();
  });
});

describe("edge auto-scroll", () => {
  it("scrolls left near the left edge and right near the right edge", () => {
    expect(edgeScrollSpeed(100, 100, 800)).toBeLessThan(0);
    expect(edgeScrollSpeed(895, 100, 800)).toBeGreaterThan(0);
  });

  it("does not scroll away from the edges", () => {
    expect(edgeScrollSpeed(500, 100, 800)).toBe(0);
  });

  it("speeds up as the pointer gets closer to the edge", () => {
    expect(Math.abs(edgeScrollSpeed(101, 100, 800))).toBeGreaterThan(
      Math.abs(edgeScrollSpeed(140, 100, 800)),
    );
  });

  it("never scrolls past the track end, so an edge drag stops there", () => {
    expect(clampScrollLeft(837 + 24, 1200, 392)).toBe(808);
    expect(clampScrollLeft(-10, 1200, 392)).toBe(0);
  });

  it("stops the scrub cursor at the media end when dragged past it", () => {
    expect(scrubTimeMs(5000, 60, 20000)).toBe(20000);
    expect(scrubTimeMs(-50, 60, 20000)).toBe(0);
    expect(scrubTimeMs(600, 60, 20000)).toBe(10000);
  });
});

describe("subtitle time shift", () => {
  const events = [
    createSubtitleItem({ id: "a", start: 1000, end: 2000 }),
    createSubtitleItem({ id: "b", start: 3000, end: 4000 }),
  ];
  const both = { start: true, end: true };

  it("moves start and end of selected subtitles only", () => {
    const shifted = shiftSubtitles(events, new Set(["b"]), 500, both);
    expect(shifted[0]).toBe(events[0]);
    expect(shifted[1]).toMatchObject({ start: 3500, end: 4500 });
  });

  it("clamps times at zero when shifting backwards", () => {
    const shifted = shiftSubtitles(events, null, -1500, both);
    expect(shifted[0]).toMatchObject({ start: 0, end: 500 });
    expect(shifted[1]).toMatchObject({ start: 1500, end: 2500 });
  });

  it("keeps a moved start at or before its end", () => {
    const shifted = shiftSubtitles(events, null, 5000, {
      start: true,
      end: false,
    });
    expect(shifted[0]).toMatchObject({ start: 2000, end: 2000 });
  });
});

describe("find and replace", () => {
  const events = [
    createSubtitleItem({ id: "a", text: "Hello world", start: 0, end: 1000 }),
    createSubtitleItem({
      id: "b",
      text: "hello again, HELLO",
      start: 1000,
      end: 2000,
    }),
    createSubtitleItem({ id: "c", text: "no match", start: 2000, end: 3000 }),
  ];

  it("counts matches ignoring case unless match case is on", () => {
    expect(countMatches("hello again, HELLO", "hello", false)).toBe(2);
    expect(countMatches("hello again, HELLO", "hello", true)).toBe(1);
    expect(countMatches("a.b", ".", true)).toBe(1);
  });

  it("finds the next matching subtitle and wraps around", () => {
    expect(findNextMatchId(events, "hello", false, null, "a")).toBe("b");
    expect(findNextMatchId(events, "hello", false, null, "b")).toBe("a");
    expect(
      findNextMatchId(events, "hello", false, new Set(["c"]), "a"),
    ).toBeNull();
  });

  it("replaces only within scope and reports the count", () => {
    const result = replaceInSubtitles(
      events,
      "hello",
      "Hi",
      false,
      new Set(["b"]),
    );
    expect(result.count).toBe(2);
    expect(result.events[0]).toBe(events[0]);
    expect(result.events[1].text).toBe("Hi again, Hi");
  });

  it("does not treat the replacement text as a pattern", () => {
    const result = replaceInSubtitles(events, "world", "$&$1", true, null);
    expect(result.events[0].text).toBe("Hello $&$1");
  });
});

describe("insert before and split", () => {
  const events = [
    createSubtitleItem({ id: "a", start: 0, end: 1000, text: "one" }),
    createSubtitleItem({ id: "b", start: 1500, end: 2000, text: "two" }),
  ];

  it("inserts before the given id, or at the start when it is missing", () => {
    const item = createSubtitleItem({ id: "x", start: 0, end: 1 });
    expect(insertBefore(events, "b", [item]).map((e) => e.id)).toEqual([
      "a",
      "x",
      "b",
    ]);
    expect(insertBefore(events, "missing", [item])[0].id).toBe("x");
  });

  it("creates a preceding subtitle that ends at the target and starts at the previous end", () => {
    const item = createPrecedingSubtitle(events, "b", "Default", 5000);
    expect([item?.start, item?.end]).toEqual([1000, 1500]);
    const first = createPrecedingSubtitle(events, "a", "Default", 5000);
    expect([first?.start, first?.end]).toEqual([0, 0]);
  });

  it("splits at the playhead, keeping the text in both halves", () => {
    const result = splitSubtitle(events, "a", 400, 10);
    expect(result?.events.map((e) => [e.start, e.end, e.text])).toEqual([
      [0, 400, "one"],
      [400, 1000, "one"],
      [1500, 2000, "two"],
    ]);
    expect(result?.ids[0]).toBe("a");
  });

  it("refuses a split that would leave a half shorter than the minimum", () => {
    expect(splitSubtitle(events, "a", 5, 10)).toBeNull();
    expect(splitSubtitle(events, "a", 995, 10)).toBeNull();
    expect(splitSubtitle(events, "missing", 400, 10)).toBeNull();
  });
});

describe("joinSubtitles", () => {
  it("merges the selection into one subtitle spanning all of it", () => {
    const events = [
      createSubtitleItem({ id: "a", start: 0, end: 1000, text: "one" }),
      createSubtitleItem({ id: "b", start: 800, end: 2000, text: "" }),
      createSubtitleItem({ id: "c", start: 2000, end: 3000, text: "three" }),
    ];
    const result = joinSubtitles(events, new Set(["c", "a"]));
    expect(result?.events.map((e) => [e.start, e.end, e.text])).toEqual([
      [0, 3000, "one three"],
      [800, 2000, ""],
    ]);
    expect(result?.id).toBe("a");
  });

  it("needs at least two subtitles", () => {
    const events = [createSubtitleItem({ id: "a", start: 0, end: 1000 })];
    expect(joinSubtitles(events, new Set(["a"]))).toBeNull();
  });
});

describe("snapRange", () => {
  const targets = [1000, 3000];

  it("pulls a start edge onto a nearby target and keeps the end fixed", () => {
    expect(snapRange({ start: 1004, end: 2000 }, "start", targets, 8)).toEqual({
      start: 1000,
      end: 2000,
    });
  });

  it("leaves the range alone when no target is within the threshold", () => {
    const range = { start: 1500, end: 2000 };
    expect(snapRange(range, "end", targets, 8)).toEqual(range);
  });

  it("snaps a moved block by its closer edge and keeps its length", () => {
    expect(snapRange({ start: 2996, end: 3996 }, "move", targets, 8)).toEqual({
      start: 3000,
      end: 4000,
    });
  });

  it("never crosses the minimum length when snapping an edge", () => {
    expect(snapRange({ start: 995, end: 1000 }, "start", [1000], 8)).toEqual({
      start: 990,
      end: 1000,
    });
  });
});

describe("findBoundary", () => {
  const events = [
    createSubtitleItem({ start: 1000, end: 2000 }),
    createSubtitleItem({ start: 3000, end: 4000 }),
  ];

  it("finds the nearest start or end after and before the time", () => {
    expect(findBoundary(events, 1500, 1)).toBe(2000);
    expect(findBoundary(events, 1500, -1)).toBe(1000);
  });

  it("returns null when there is no boundary in that direction", () => {
    expect(findBoundary(events, 4000, 1)).toBeNull();
    expect(findBoundary(events, 500, -1)).toBeNull();
  });
});

describe("sortByStart", () => {
  it("orders by start, then end, keeping the input untouched", () => {
    const a = createSubtitleItem({ id: "a", start: 2000, end: 3000 });
    const b = createSubtitleItem({ id: "b", start: 1000, end: 4000 });
    const c = createSubtitleItem({ id: "c", start: 1000, end: 2000 });
    const input = [a, b, c];
    expect(sortByStart(input).map((e) => e.id)).toEqual(["c", "b", "a"]);
    expect(input.map((e) => e.id)).toEqual(["a", "b", "c"]);
  });
});

describe("toggleComment", () => {
  const events = () => [
    createSubtitleItem({ id: "a", start: 0, end: 1000 }),
    createSubtitleItem({ id: "b", start: 1000, end: 2000, comment: true }),
  ];

  it("makes every selected subtitle a comment when any is not one", () => {
    const result = toggleComment(events(), new Set(["a", "b"]));
    expect(result.map((e) => e.comment)).toEqual([true, true]);
  });

  it("clears the comment flag when all selected subtitles are comments", () => {
    const result = toggleComment(events(), new Set(["b"]));
    expect(result.map((e) => e.comment)).toEqual([false, false]);
  });
});

describe("applyLeadInOut", () => {
  it("stops lead in at the previous subtitle and lead out at the next one", () => {
    const events = [
      createSubtitleItem({ id: "a", start: 0, end: 1000 }),
      createSubtitleItem({ id: "b", start: 1500, end: 2000 }),
      createSubtitleItem({ id: "c", start: 3000, end: 4000 }),
    ];
    const result = applyLeadInOut(events, new Set(["b"]), 2000, 2000);
    expect(result[1]).toMatchObject({ start: 1000, end: 3000 });
    expect(result[0]).toBe(events[0]);
  });

  it("never moves a start below zero", () => {
    const events = [createSubtitleItem({ id: "a", start: 300, end: 1000 })];
    const result = applyLeadInOut(events, new Set(["a"]), 5000, 0);
    expect(result[0].start).toBe(0);
  });
});

describe("nudgeFrame", () => {
  it("moves the start by one frame and keeps the minimum length", () => {
    const item = createSubtitleItem({ start: 1000, end: 1020 });
    expect(nudgeFrame(item, "start", 1, 25).start).toBe(1020 - 10);
    expect(nudgeFrame(item, "start", -1, 25).start).toBe(960);
  });

  it("moves the end by one frame", () => {
    const item = createSubtitleItem({ start: 1000, end: 2000 });
    expect(nudgeFrame(item, "end", 1, 25).end).toBe(2040);
  });

  it("steps to the next real frame time when frame times are loaded", () => {
    const item = createSubtitleItem({ start: 1000, end: 2000 });
    expect(nudgeFrame(item, "end", 1, 25, [1000, 1500, 2100]).end).toBe(2100);
    expect(nudgeFrame(item, "end", -1, 25, [1000, 1500, 2100]).end).toBe(1500);
  });
});

describe("colorTags", () => {
  it("converts #RRGGBB to ASS BGR override tags", () => {
    expect(colorTags("#FF8000")).toEqual(["{\\c&H0080FF&}", "{\\c}"]);
  });

  it("returns null for an invalid color", () => {
    expect(colorTags("red")).toBeNull();
  });
});

describe("scopeIds", () => {
  const events = [
    createSubtitleItem({ id: "a", style: "Default", start: 0, end: 1000 }),
    createSubtitleItem({ id: "b", style: "Sign", start: 0, end: 1000 }),
    createSubtitleItem({ id: "c", style: "Default", start: 0, end: 1000 }),
  ];

  it("uses the selection snapshot for selected mode", () => {
    expect([...scopeIds(events, "selected", new Set(["b"]), [])]).toEqual([
      "b",
    ]);
  });

  it("returns every subtitle whose style is picked", () => {
    expect([...scopeIds(events, "styles", new Set(), ["Default"])]).toEqual([
      "a",
      "c",
    ]);
  });

  it("returns nothing when no style is picked", () => {
    expect(scopeIds(events, "styles", new Set(), []).size).toBe(0);
  });
});

describe("regular expression find and replace", () => {
  it("counts only non-empty regex matches", () => {
    expect(countMatches("a1 b22", "\\d+", false, true)).toBe(2);
    expect(countMatches("abc", "x*", false, true)).toBe(0);
    expect(countMatches("a.b axb", "a.b", false, false)).toBe(1);
  });

  it("expands group references in the replacement", () => {
    const events = [
      createSubtitleItem({ id: "a", start: 0, end: 1, text: "John Smith" }),
    ];
    const result = replaceInSubtitles(
      events,
      "(\\w+) (\\w+)",
      "$2, $1",
      true,
      null,
      true,
    );
    expect(result.count).toBe(1);
    expect(result.events[0].text).toBe("Smith, John");
  });

  it("keeps the literal replacement for plain-text search", () => {
    const events = [
      createSubtitleItem({ id: "a", start: 0, end: 1, text: "cat" }),
    ];
    const result = replaceInSubtitles(events, "cat", "$&!", false, null);
    expect(result.events[0].text).toBe("$&!");
  });

  it("highlights every regex match, even when the pattern has groups", () => {
    expect(highlightSegments("ab12cd345", "(\\d)+", false, true)).toEqual([
      { text: "ab", match: false },
      { text: "12", match: true },
      { text: "cd", match: false },
      { text: "345", match: true },
    ]);
  });

  it("highlights nothing for an invalid pattern instead of throwing", () => {
    expect(highlightSegments("a(b", "(", false, true)).toEqual([
      { text: "a(b", match: false },
    ]);
  });
});

describe("highlightSegments", () => {
  it("marks matches case-insensitively by default", () => {
    expect(highlightSegments("Hello hello", "HELLO", false)).toEqual([
      { text: "Hello", match: true },
      { text: " ", match: false },
      { text: "hello", match: true },
    ]);
  });

  it("respects match case", () => {
    expect(
      highlightSegments("Hello hello", "hello", true).filter((s) => s.match),
    ).toEqual([{ text: "hello", match: true }]);
  });

  it("treats regex characters in the query literally", () => {
    expect(highlightSegments("a.b axb", "a.b", false)).toEqual([
      { text: "a.b", match: true },
      { text: " axb", match: false },
    ]);
  });

  it("returns the whole text unmarked for an empty query", () => {
    expect(highlightSegments("abc", "", false)).toEqual([
      { text: "abc", match: false },
    ]);
  });
});

describe("swapSubtitleContent", () => {
  it("exchanges text and style but keeps each timing", () => {
    const events = [
      createSubtitleItem({
        id: "a",
        start: 0,
        end: 1000,
        text: "one",
        style: "Top",
      }),
      createSubtitleItem({
        id: "b",
        start: 2000,
        end: 3000,
        text: "two",
        style: "Bottom",
      }),
    ];
    const [a, b] = swapSubtitleContent(events, "a", "b");
    expect([a.text, a.style, a.start, a.end]).toEqual([
      "two",
      "Bottom",
      0,
      1000,
    ]);
    expect([b.text, b.style, b.start, b.end]).toEqual([
      "one",
      "Top",
      2000,
      3000,
    ]);
  });

  it("returns the list unchanged for an unknown id", () => {
    const events = [createSubtitleItem({ id: "a", start: 0, end: 1000 })];
    expect(swapSubtitleContent(events, "a", "missing")).toBe(events);
  });
});

describe("applyGaps", () => {
  const events = () => [
    createSubtitleItem({ id: "a", start: 0, end: 1000 }),
    createSubtitleItem({ id: "b", start: 2000, end: 3000 }),
    createSubtitleItem({ id: "c", start: 4000, end: 5000 }),
  ];

  it("inserts a gap cumulatively after the first selected line", () => {
    const result = applyGaps(events(), new Set(["a", "b", "c"]), 500, "insert");
    expect(result.map((e) => [e.start, e.end])).toEqual([
      [0, 1000],
      [2500, 3500],
      [5000, 6000],
    ]);
  });

  it("removes a gap but never moves a line before the previous one ends", () => {
    const result = applyGaps(
      events(),
      new Set(["a", "b", "c"]),
      1500,
      "remove",
    );
    expect(result.map((e) => [e.start, e.end])).toEqual([
      [0, 1000],
      [1000, 2000],
      [2000, 3000],
    ]);
  });

  it("leaves unselected lines alone", () => {
    const list = events();
    const result = applyGaps(list, new Set(["b", "c"]), 500, "insert");
    expect(result[0]).toBe(list[0]);
    expect(result[1].start).toBe(2000);
    expect(result[2].start).toBe(4500);
  });
});

describe("override tags", () => {
  it("lists every tag across blocks", () => {
    expect(listOverrideTags("{\\b1\\fs20}hi{\\i1}there")).toEqual([
      "\\b1",
      "\\fs20",
      "\\i1",
    ]);
  });

  it("removes only the named tag and drops blocks left empty", () => {
    expect(removeOverrideTag("{\\fs20\\fscx90}a{\\b1}b", "fs")).toBe(
      "{\\fscx90}a{\\b1}b",
    );
    expect(removeOverrideTag("{\\b1}text", "b")).toBe("text");
  });

  it("adds a tag inside a leading block and replaces an existing one", () => {
    expect(addOverrideTag("{\\i1}text", "\\b1")).toBe("{\\b1\\i1}text");
    expect(addOverrideTag("{\\b0}text", "\\b1")).toBe("{\\b1}text");
    expect(addOverrideTag("text", "\\an5")).toBe("{\\an5}text");
  });
});

describe("subtitle list guard paths", () => {
  const first = createSubtitleItem({ id: "a", start: 0, end: 1000 });
  const second = createSubtitleItem({ id: "b", start: 2000, end: 3000 });

  it("rejects a range whose target subtitle was removed", () => {
    expect(() => selectSubtitleRange([first, second], "a", "gone")).toThrow(
      "no longer exists",
    );
  });

  it("leaves the list unchanged for out-of-range or same-position moves", () => {
    const list = [1, 2, 3];
    expect(moveItem(list, -1, 0)).toBe(list);
    expect(moveItem(list, 3, 0)).toBe(list);
    expect(moveItem(list, 1, 1)).toBe(list);
  });

  it("returns null when the preceding anchor does not exist", () => {
    expect(
      createPrecedingSubtitle([first], "gone", "Default", 1000),
    ).toBeNull();
  });

  it("returns the events untouched when duplicating an empty selection", () => {
    const events = [first, second];
    expect(duplicateShift(events, new Set(), 1)).toEqual({
      events,
      ids: [],
    });
  });

  it("clamps a start moved past its end to the end", () => {
    const [moved] = shiftSubtitles([first], null, 5000, {
      start: true,
      end: false,
    });
    expect(moved).toMatchObject({ start: 1000, end: 1000 });
  });

  it("clamps an end moved before its start to the start", () => {
    const [moved] = shiftSubtitles([second], null, -1500, {
      start: false,
      end: true,
    });
    expect(moved).toMatchObject({ start: 2000, end: 2000 });
  });
});
