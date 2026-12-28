import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  useTimeline,
  type Timeline,
} from "@/modules/timeline/hooks/useTimeline";
import type { SubtitleItem } from "@/modules/ass/utils/types";

const event = (end: number): SubtitleItem =>
  ({ id: `e${end}`, start: 0, end, text: "" }) as SubtitleItem;

let latest: Timeline | null = null;

/** A ref must be attached to a DOM node for the hook to measure the wave width. */
const Harness = (props: Parameters<typeof useTimeline>[0]) => {
  latest = useTimeline(props);
  return <div ref={latest.waveWrapRef} />;
};

beforeEach(() => {
  latest = null;
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(1200);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("useTimeline", () => {
  it("uses a 60 second timeline without media and keeps the default zoom", () => {
    render(<Harness events={[]} mediaUrl={null} mediaDurationMs={0} />);
    expect(latest?.timelineMs).toBe(60_000);
    expect(latest?.effectivePx).toBe(60);
  });

  it("follows the media duration, then grows to cover later subtitles", () => {
    const { rerender } = render(
      <Harness events={[]} mediaUrl="blob:m" mediaDurationMs={30_000} />,
    );
    expect(latest?.timelineMs).toBe(30_000);

    rerender(
      <Harness
        events={[event(45_000)]}
        mediaUrl="blob:m"
        mediaDurationMs={30_000}
      />,
    );
    expect(latest?.timelineMs).toBe(45_000);
  });

  it("extends the timeline past the last subtitle when no media is loaded", () => {
    render(
      <Harness events={[event(90_000)]} mediaUrl={null} mediaDurationMs={0} />,
    );
    expect(latest?.timelineMs).toBe(100_000);
  });

  it("zooms in and out but never below the fit-to-width zoom", () => {
    render(<Harness events={[]} mediaUrl={null} mediaDurationMs={0} />);

    act(() => latest?.zoomBy(2));
    expect(latest?.effectivePx).toBe(120);

    // 1200px fits a 60s timeline at 20px/s, which is the floor for zooming out.
    act(() => latest?.zoomBy(0.01));
    expect(latest?.effectivePx).toBe(20);
  });

  it("caps zoom at the maximum pixels per second", () => {
    render(<Harness events={[]} mediaUrl={null} mediaDurationMs={0} />);
    act(() => latest?.zoomBy(100));
    expect(latest?.effectivePx).toBe(1200);
  });
});
