import { describe, expect, it } from "vitest";
import {
  frameTimesFromSeconds,
  parseTimecodes,
} from "@/modules/media/utils/frameTimes";
import {
  frameTicksBetween,
  nearestFrameTime,
  quantizeRange,
  snapToFrame,
  stepFrameInTimes,
} from "@/modules/timeline/utils/timeline";

describe("parseTimecodes", () => {
  it("skips the v2 header and sorts the times", () => {
    const text = "# timecode format v2\n40\n0\n83.5\n";
    expect(parseTimecodes(text)).toEqual({
      times: [0, 40, 83.5],
      skipped: 0,
    });
  });

  it("counts lines that are not times and drops duplicates", () => {
    const { times, skipped } = parseTimecodes("0\n40\n40\nabc\n-5\n");
    expect(times).toEqual([0, 40]);
    expect(skipped).toBe(2);
  });
});

describe("frameTimesFromSeconds", () => {
  it("converts ffprobe seconds to sorted unique milliseconds", () => {
    expect(frameTimesFromSeconds([0.084, 0, 0.042, 0.042])).toEqual([
      0, 42, 84,
    ]);
  });
});

describe("stepFrameInTimes", () => {
  // Uneven gaps, as in a variable-frame-rate clip.
  const times = [0, 40, 120, 160];

  it("moves to the next real frame, even across a long gap", () => {
    expect(stepFrameInTimes(times, 40, 1)).toBe(120);
  });

  it("moves to the previous real frame from a position between frames", () => {
    expect(stepFrameInTimes(times, 100, -1)).toBe(40);
  });

  it("does not treat the frame the cursor sits on as the next one", () => {
    expect(stepFrameInTimes(times, 120, 1)).toBe(160);
  });

  it("returns null at either end of the list", () => {
    expect(stepFrameInTimes(times, 160, 1)).toBeNull();
    expect(stepFrameInTimes(times, 0, -1)).toBeNull();
  });
});

describe("frame-time snapping", () => {
  // Uneven gaps: a 40 ms frame, then a 100 ms gap (VFR).
  const times = [0, 40, 140, 180];

  it("snaps to the nearest real frame time, including before the first and after the last", () => {
    expect(nearestFrameTime(60, times)).toBe(40);
    expect(nearestFrameTime(100, times)).toBe(140);
    expect(nearestFrameTime(-50, times)).toBe(0);
    expect(nearestFrameTime(900, times)).toBe(180);
  });

  it("returns the input when there are no frame times", () => {
    expect(nearestFrameTime(123, [])).toBe(123);
  });

  it("uses frame times in snapToFrame and falls back to the grid without them", () => {
    expect(snapToFrame(100, 25, times)).toBe(140);
    expect(snapToFrame(100, 25)).toBe(120);
  });

  it("quantizes dragged edges to real frame times", () => {
    expect(
      quantizeRange({ start: 70, end: 500 }, "start", 25, 1000, times),
    ).toEqual({ start: 40, end: 500 });
  });

  it("lists frame ticks in view only when frames are wide enough to draw", () => {
    expect(frameTicksBetween(times, 0, 150, 1000)).toEqual([0, 40, 140]);
    expect(frameTicksBetween(times, 0, 150, 1)).toEqual([]);
    expect(frameTicksBetween([0], 0, 150, 1000)).toEqual([]);
  });
});
