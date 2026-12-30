import { act, renderHook } from "@testing-library/react";
import { createStore, Provider } from "jotai";
import { createElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { useSubtitleEditing } from "@/modules/editor/hooks/useSubtitleEditing";
import { scriptAtom } from "@/modules/ass/state/script";
import { createEmptyScript, createSubtitleItem } from "@/modules/ass/utils/ass";
import { overlappingSubtitleIds } from "@/modules/subtitles/utils/subtitles";
import {
  applyDrag,
  MIN_SUBTITLE_MS,
  quantizeRange,
  snapRange,
} from "@/modules/timeline/utils/timeline";

const DURATION = 60_000;

describe("applyDrag under rapid successive moves", () => {
  it("converges to the position of the last move when each move starts from the drag origin", () => {
    const origin = { start: 5000, end: 7000 };
    const deltas = [400, 1200, -900, 3300, 250];

    const results = deltas.map((delta) =>
      applyDrag(origin, "move", delta, DURATION),
    );

    expect(results[results.length - 1]).toEqual(
      applyDrag(origin, "move", 250, DURATION),
    );
  });

  it("keeps the subtitle length while a move is clamped at the timeline edges", () => {
    const range = { start: 1000, end: 4000 };

    expect(applyDrag(range, "move", -999_999, DURATION)).toEqual({
      start: 0,
      end: 3000,
    });
    expect(applyDrag(range, "move", 999_999, DURATION)).toEqual({
      start: DURATION - 3000,
      end: DURATION,
    });
  });

  it("never returns an end before its start for start and end drags at identical times", () => {
    const point = { start: 3000, end: 3000 };

    for (const delta of [-5000, -1, 0, 1, 5000]) {
      const startDrag = applyDrag(point, "start", delta, DURATION);
      const endDrag = applyDrag(point, "end", delta, DURATION);
      expect(startDrag.end - startDrag.start).toBeGreaterThanOrEqual(0);
      expect(endDrag.end).toBeGreaterThanOrEqual(endDrag.start);
    }
  });

  it("keeps a minimum length when the start edge is dragged past the end", () => {
    const range = { start: 3000, end: 4000 };
    const result = applyDrag(range, "start", 5000, DURATION);

    expect(result.start).toBe(4000 - MIN_SUBTITLE_MS);
    expect(result.end).toBe(4000);
  });
});

describe("snapping and quantizing identical times", () => {
  it("does not invert a zero-length range when quantized to frames", () => {
    const range = { start: 4010, end: 4010 };

    for (const mode of ["start", "end", "move"] as const) {
      const result = quantizeRange(range, mode, 25, DURATION);
      expect(result.end).toBeGreaterThanOrEqual(result.start);
    }
  });

  it("keeps the range unchanged when a snap target is not within the threshold", () => {
    const range = { start: 1000, end: 2000 };

    expect(snapRange(range, "move", [5000], 100)).toEqual(range);
  });
});

describe("overlapping subtitle blocks", () => {
  const item = (id: string, start: number, end: number) =>
    createSubtitleItem({ id, start, end, text: id });

  const wrapperFor =
    (store: ReturnType<typeof createStore>) =>
    ({ children }: { children: ReactNode }) =>
      createElement(Provider, { store }, children);

  it("allows a drag that makes two subtitles overlap and flags both", () => {
    const store = createStore();
    store.set(scriptAtom, {
      ...createEmptyScript(),
      events: [item("a", 0, 1000), item("b", 2000, 3000)],
    });
    const { result } = renderHook(
      () => useSubtitleEditing({ playSubtitle: vi.fn(), playFrom: vi.fn() }),
      { wrapper: wrapperFor(store) },
    );

    act(() => {
      result.current.patchSubtitle("b", { start: 500, end: 1500 });
    });

    const events = store.get(scriptAtom).events;
    expect(events.map((event) => [event.start, event.end])).toEqual([
      [0, 1000],
      [500, 1500],
    ]);
    expect([...overlappingSubtitleIds(events, new Set(["b"]))]).toEqual(["a"]);
  });

  it("converges to the last patch when a drag issues rapid updates", () => {
    const store = createStore();
    store.set(scriptAtom, {
      ...createEmptyScript(),
      events: [item("a", 0, 1000)],
    });
    const { result } = renderHook(
      () => useSubtitleEditing({ playSubtitle: vi.fn(), playFrom: vi.fn() }),
      { wrapper: wrapperFor(store) },
    );

    act(() => {
      for (const start of [100, 900, 300, 4200]) {
        result.current.patchSubtitle("a", { start, end: start + 1000 }, "drag");
      }
    });

    const [only] = store.get(scriptAtom).events;
    expect(only).toMatchObject({ start: 4200, end: 5200 });
  });
});
