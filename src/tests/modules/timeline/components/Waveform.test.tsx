import { MantineProvider } from "@mantine/core";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Waveform } from "@/modules/timeline/components/Waveform";
import { theme } from "@/config/theme";
import { setPlayheadMs } from "@/modules/timeline/state/playhead";
import { createSubtitleItem } from "@/modules/ass/utils/ass";

const wavesurfer = vi.hoisted(() => {
  const instance = {
    load: vi.fn(() => Promise.resolve()),
    zoom: vi.fn(),
    empty: vi.fn(),
    destroy: vi.fn(),
  };
  return { instance, create: vi.fn(() => instance) };
});

vi.mock("wavesurfer.js", () => ({ default: { create: wavesurfer.create } }));

type WaveformProps = ComponentProps<typeof Waveform>;

const renderWaveform = (overrides: Partial<WaveformProps> = {}) => {
  const props: WaveformProps = {
    hasMedia: true,
    peaks: null,
    spectrum: null,
    showWaveform: true,
    showSpectrum: true,
    durationMs: 10000,
    pxPerSecond: 100,
    frameRate: 1000,
    events: [],
    selectedIds: new Set<string>(),
    draggableId: null,
    onSeek: vi.fn(),
    onDraw: vi.fn(),
    onSelect: vi.fn(),
    onTimingChange: vi.fn(),
    onZoomBy: vi.fn(),
    ...overrides,
  };
  const ui = (next: WaveformProps) => (
    <MantineProvider theme={theme}>
      <Waveform {...next} />
    </MantineProvider>
  );
  const utils = render(ui(props));
  return {
    props,
    ...utils,
    rerenderWith: (next: Partial<WaveformProps>) =>
      utils.rerender(ui({ ...props, ...next })),
    track: () => utils.container.querySelector<HTMLElement>(".waveform-track")!,
    scroller: () => utils.container.querySelector<HTMLElement>(".waveform")!,
    viewport: () =>
      utils.container.querySelector<HTMLElement>(
        ".waveform .mantine-ScrollArea-viewport",
      )!,
  };
};

const pointer = (clientX: number, clientY = 90) => ({
  clientX,
  clientY,
  button: 0,
  pointerId: 1,
});

describe("Waveform", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    setPlayheadMs(0);
  });

  it("shows a hint and hides the timeline until media is open", () => {
    const { scroller } = renderWaveform({ hasMedia: false });

    expect(screen.getByText("Open media to see its waveform.")).toBeTruthy();
    expect(scroller().hasAttribute("hidden")).toBe(true);
  });

  it("marks selected blocks and shows edge handles only on the draggable block", () => {
    const first = createSubtitleItem({
      id: "a",
      start: 0,
      end: 1000,
      text: "Hello {\\b1}world{\\b0}",
    });
    const second = createSubtitleItem({
      id: "b",
      start: 2000,
      end: 3000,
      text: "Second",
    });
    const { container } = renderWaveform({
      events: [first, second],
      selectedIds: new Set(["a"]),
      draggableId: "a",
    });

    expect(screen.getByTitle("Hello world").classList).toContain("selected");
    expect(screen.getByTitle("Second").classList).not.toContain("selected");
    expect(container.querySelectorAll(".subtitle-handle")).toHaveLength(2);
  });

  it("does not mount blocks that are far outside the visible window", () => {
    const near = createSubtitleItem({
      id: "n",
      start: 1000,
      end: 2000,
      text: "near",
    });
    const far = createSubtitleItem({
      id: "f",
      start: 9000,
      end: 9500,
      text: "far",
    });
    renderWaveform({ events: [near, far] });

    expect(screen.getByTitle("near")).toBeTruthy();
    expect(screen.queryByTitle("far")).toBeNull();
  });

  it("selects a block on click, and ctrl-click adds it without starting a drag", () => {
    const item = createSubtitleItem({
      id: "a",
      start: 0,
      end: 1000,
      text: "A",
    });
    const other = createSubtitleItem({
      id: "b",
      start: 2000,
      end: 3000,
      text: "B",
    });
    const { props } = renderWaveform({ events: [item, other] });

    fireEvent.pointerDown(screen.getByTitle("B"), pointer(0));
    fireEvent.pointerUp(window, pointer(0));
    expect(props.onSelect).toHaveBeenLastCalledWith("b", false);

    fireEvent.pointerDown(screen.getByTitle("A"), {
      ...pointer(0),
      ctrlKey: true,
    });
    fireEvent.pointerMove(window, pointer(300));
    expect(props.onSelect).toHaveBeenLastCalledWith("a", true);
    expect(props.onTimingChange).not.toHaveBeenCalled();
  });

  it("moves the draggable block by the pointer distance", () => {
    const item = createSubtitleItem({
      id: "a",
      start: 1000,
      end: 2000,
      text: "A",
    });
    const { props } = renderWaveform({
      events: [item],
      selectedIds: new Set(["a"]),
      draggableId: "a",
    });

    fireEvent.pointerDown(screen.getByTitle("A"), pointer(0));
    fireEvent.pointerMove(window, pointer(200));
    fireEvent.pointerUp(window, pointer(200));

    expect(props.onTimingChange).toHaveBeenCalledWith(
      "a",
      3000,
      4000,
      "timing:1",
    );
  });

  it("drags the start handle and clamps it so it cannot pass the end", () => {
    const item = createSubtitleItem({
      id: "a",
      start: 1000,
      end: 2000,
      text: "A",
    });
    const { props, container } = renderWaveform({
      events: [item],
      selectedIds: new Set(["a"]),
      draggableId: "a",
    });
    const startHandle = container.querySelector(".subtitle-handle.start")!;

    fireEvent.pointerDown(startHandle, pointer(0));
    fireEvent.pointerMove(window, pointer(50));
    expect(props.onTimingChange).toHaveBeenLastCalledWith(
      "a",
      1500,
      2000,
      "timing:1",
    );

    fireEvent.pointerMove(window, pointer(1000));
    fireEvent.pointerUp(window, pointer(1000));
    expect(props.onTimingChange).toHaveBeenLastCalledWith(
      "a",
      1990,
      2000,
      "timing:1",
    );
  });

  it("snaps a dragged edge to the video frame grid", () => {
    const item = createSubtitleItem({
      id: "a",
      start: 1000,
      end: 2000,
      text: "A",
    });
    const { props, container } = renderWaveform({
      events: [item],
      selectedIds: new Set(["a"]),
      draggableId: "a",
      frameRate: 25,
    });
    const startHandle = container.querySelector(".subtitle-handle.start")!;

    fireEvent.pointerDown(startHandle, pointer(0));
    fireEvent.pointerMove(window, pointer(45));
    // 1450 ms rounds to the 40 ms frame at 1440 ms.
    expect(props.onTimingChange).toHaveBeenLastCalledWith(
      "a",
      1440,
      2000,
      "timing:1",
    );
    fireEvent.pointerUp(window, pointer(45));
  });

  it("draws a new range on the wave area, but a plain click seeks instead", () => {
    const { props, track, container } = renderWaveform();

    fireEvent.pointerDown(track(), pointer(100));
    fireEvent.pointerMove(window, pointer(400));
    expect(container.querySelector(".subtitle-draft")).not.toBeNull();
    fireEvent.pointerUp(window, pointer(400));
    expect(props.onDraw).toHaveBeenCalledWith(1000, 4000);

    fireEvent.pointerDown(track(), pointer(200));
    fireEvent.pointerUp(window, pointer(200));
    expect(props.onSeek).toHaveBeenLastCalledWith(2000);
    expect(props.onDraw).toHaveBeenCalledTimes(1);
  });

  it("presses above or below the subtitle lane scrub instead of drawing", () => {
    const { props, container, track } = renderWaveform();

    for (const clientY of [10, 140]) {
      fireEvent.pointerDown(track(), { ...pointer(300), clientY });
      fireEvent.pointerMove(window, { ...pointer(600), clientY });
      expect(container.querySelector(".subtitle-draft")).toBeNull();
      fireEvent.pointerUp(window, { ...pointer(600), clientY });
    }
    expect(props.onSeek).toHaveBeenLastCalledWith(6000);
    expect(props.onDraw).not.toHaveBeenCalled();
  });

  it("scrubs from the ruler and clamps the seek time to the media duration", () => {
    const { props, container } = renderWaveform();
    const ruler = container.querySelector(".waveform-ruler")!;

    fireEvent.pointerDown(ruler, { ...pointer(500), clientY: 10 });
    expect(props.onSeek).toHaveBeenLastCalledWith(5000);

    fireEvent.pointerMove(window, { ...pointer(5000), clientY: 10 });
    fireEvent.pointerUp(window, { ...pointer(5000), clientY: 10 });
    expect(props.onSeek).toHaveBeenLastCalledWith(10000);
  });

  it("zooms on ctrl+wheel only", () => {
    const { props, viewport } = renderWaveform();

    fireEvent.wheel(viewport(), { ctrlKey: true, deltaY: -100 });
    expect(props.onZoomBy).toHaveBeenLastCalledWith(1.2);

    fireEvent.wheel(viewport(), { metaKey: true, deltaY: 100 });
    expect(props.onZoomBy).toHaveBeenLastCalledWith(1 / 1.2);

    fireEvent.wheel(viewport(), { deltaY: -100 });
    expect(props.onZoomBy).toHaveBeenCalledTimes(2);
  });

  it("loads precomputed peaks, re-zooms on change and ignores a failed load", async () => {
    const peaks = new Float32Array(300);
    const { rerenderWith, unmount } = renderWaveform({ peaks });

    expect(wavesurfer.create).toHaveBeenCalledTimes(1);
    expect(wavesurfer.instance.load).toHaveBeenCalledWith("", [peaks], 3);
    await waitFor(() =>
      expect(wavesurfer.instance.zoom).toHaveBeenCalledWith(100),
    );

    rerenderWith({ pxPerSecond: 200 });
    expect(wavesurfer.instance.zoom).toHaveBeenLastCalledWith(200);

    unmount();
    expect(wavesurfer.instance.destroy).toHaveBeenCalledTimes(1);
  });

  it("clears the waveform when there are no peaks and survives a rejected load", async () => {
    const { rerenderWith } = renderWaveform({ peaks: null });
    expect(wavesurfer.instance.empty).toHaveBeenCalledTimes(1);

    wavesurfer.instance.load.mockRejectedValueOnce(new Error("decode failed"));
    rerenderWith({ peaks: new Float32Array(100) });
    await Promise.resolve();
    expect(wavesurfer.instance.zoom).not.toHaveBeenCalled();
  });

  it("positions the playhead from the shared playhead store", () => {
    setPlayheadMs(2500);
    const { track } = renderWaveform();

    const playhead = track().querySelector<HTMLElement>(".playhead")!;
    expect(playhead.style.left).toBe("250px");
  });

  it("hides the wave and the spectrum when their toggles are off", () => {
    const { track, rerenderWith } = renderWaveform({
      peaks: new Float32Array(10),
      spectrum: new Uint8Array(48),
    });
    expect(
      track().querySelector<HTMLElement>(".waveform-wave")!.style.display,
    ).toBe("");
    expect(track().querySelector(".waveform-spectrum")).not.toBeNull();

    rerenderWith({ showWaveform: false, showSpectrum: false });
    expect(
      track().querySelector<HTMLElement>(".waveform-wave")!.style.display,
    ).toBe("none");
    expect(track().querySelector(".waveform-spectrum")).toBeNull();
  });
});
