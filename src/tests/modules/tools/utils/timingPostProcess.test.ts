import { describe, expect, it } from "vitest";
import { createSubtitleItem } from "@/modules/ass/utils/ass";
import { makeAdjacentContinuous } from "@/modules/tools/utils/timingPostProcess";

describe("makeAdjacentContinuous", () => {
  const events = [
    createSubtitleItem({ id: "a", start: 0, end: 1000 }),
    createSubtitleItem({ id: "b", start: 1200, end: 2000 }),
  ];

  it("closes a small gap at the bias position", () => {
    const [a, b] = makeAdjacentContinuous(
      events,
      new Set(["a", "b"]),
      500,
      0.5,
    );
    expect(a.end).toBe(1100);
    expect(b.start).toBe(1100);
  });

  it("extends the earlier subtitle when bias is 1", () => {
    const [a, b] = makeAdjacentContinuous(events, new Set(["a", "b"]), 500, 1);
    expect(a.end).toBe(1200);
    expect(b.start).toBe(1200);
  });

  it("leaves gaps above the threshold alone", () => {
    const result = makeAdjacentContinuous(
      events,
      new Set(["a", "b"]),
      100,
      0.5,
    );
    expect(result).toEqual(events);
  });

  it("never moves a subtitle outside the selection", () => {
    const result = makeAdjacentContinuous(events, new Set(["a"]), 500, 0.5);
    expect(result[1]).toBe(events[1]);
    expect(result[0].end).toBe(1000);
  });
});
