import { notifications } from "@mantine/notifications";
import { act, renderHook, waitFor } from "@testing-library/react";
import { createStore, Provider } from "jotai";
import { createElement, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useMediaPlayback } from "@/modules/media/hooks/useMediaPlayback";
import { frameRateAtom } from "@/modules/timeline/state/frameRate";
import {
  audioTrackFileAtom,
  loadedMediaFileAtom,
  pendingMediaFileAtom,
  videoResolutionAtom,
  videoZoomAtom,
} from "@/modules/media/state/media";
import {
  defaultVideoZoomAtom,
  keepAudioTrackAtom,
  spectrumQualityAtom,
  waveformDensityAtom,
} from "@/modules/settings/state/preferences";
import {
  getPlayheadMs,
  setPlayheadMs,
} from "@/modules/timeline/state/playhead";
import { decodeWaveform } from "@/modules/media/utils/media";

vi.mock("@mantine/notifications", () => ({
  notifications: { show: vi.fn(), hide: vi.fn(), update: vi.fn() },
}));
vi.mock("@/modules/media/utils/media", () => ({ decodeWaveform: vi.fn() }));

type Deferred<T> = { promise: Promise<T>; resolve: (value: T) => void };
const deferred = <T,>(): Deferred<T> => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
};

const decoded = (value: number) => ({
  peaks: Float32Array.of(value),
  spectrum: new Uint8Array(0),
  durationMs: 2000,
});

const makeVideo = (currentTime = 0) => ({
  paused: true,
  currentTime,
  duration: 12.5,
  play: vi.fn(() => Promise.resolve()),
  pause: vi.fn(),
});

let store: ReturnType<typeof createStore>;
const wrapper = ({ children }: { children: ReactNode }) =>
  createElement(Provider, { store }, children);

/** Renders the hook and attaches a fake <video> to its ref, as the Media Player would. */
const setup = (video = makeVideo()) => {
  const hook = renderHook(() => useMediaPlayback(), { wrapper });
  hook.result.current.mediaRef.current = video as unknown as HTMLVideoElement;
  return { ...hook, video };
};

const loadFile = async (
  result: ReturnType<typeof setup>["result"],
  file = new File(["x"], "clip.mp4"),
) => {
  await act(async () => {
    await result.current.openMedia(file);
  });
};

beforeEach(() => {
  store = createStore();
  vi.clearAllMocks();
  URL.createObjectURL = vi.fn(() => "blob:media-1");
  URL.revokeObjectURL = vi.fn();
  vi.mocked(decodeWaveform).mockResolvedValue(decoded(0.5));
  setPlayheadMs(0);
});

afterEach(() => {
  setPlayheadMs(0);
});

describe("useMediaPlayback loading", () => {
  it("creates an object URL, decodes the waveform, and exposes the peaks", async () => {
    const { result } = setup();
    await loadFile(result);

    expect(result.current.mediaUrl).toBe("blob:media-1");
    expect(result.current.peaks).toEqual(Float32Array.of(0.5));
    expect(notifications.show).toHaveBeenCalledWith(
      expect.objectContaining({ id: "waveform", loading: true }),
    );
    expect(notifications.hide).toHaveBeenCalledWith("waveform");
  });

  it("ignores a null file", async () => {
    const { result } = setup();
    await act(async () => {
      await result.current.openMedia(null);
    });

    expect(URL.createObjectURL).not.toHaveBeenCalled();
    expect(result.current.mediaUrl).toBeNull();
  });

  it("detaches the audio track when a new video opens by default", async () => {
    store.set(audioTrackFileAtom, new File(["a"], "voice.mp3"));
    const { result } = setup();
    await loadFile(result, new File(["y"], "next.mp4"));
    expect(store.get(audioTrackFileAtom)).toBeNull();
  });

  it("keeps the audio track when the keep setting is on", async () => {
    store.set(keepAudioTrackAtom, true);
    const track = new File(["a"], "voice.mp3");
    store.set(audioTrackFileAtom, track);
    const { result } = setup();
    await loadFile(result, new File(["y"], "next.mp4"));
    expect(store.get(audioTrackFileAtom)).toBe(track);
    localStorage.removeItem("audio.keepOnNewVideo");
  });

  it("promotes an attached track to the media on close without keeping a duplicate", async () => {
    const track = new File(["a"], "voice.mp3");
    const { result } = setup();
    await loadFile(result);
    act(() => store.set(audioTrackFileAtom, track));
    act(() => result.current.closeVideo());
    await waitFor(() => expect(store.get(loadedMediaFileAtom)).toBe(track));
    expect(store.get(audioTrackFileAtom)).toBeNull();
  });

  it("applies the default zoom and clears stale resolution when opening media", async () => {
    store.set(defaultVideoZoomAtom, 1.5);
    store.set(videoResolutionAtom, { x: 640, y: 480 });
    const { result } = setup();
    await loadFile(result);
    expect(store.get(videoZoomAtom)).toBe(1.5);
    expect(store.get(videoResolutionAtom)).toBeNull();
    act(() => store.set(videoZoomAtom, 2));
    act(() => store.set(defaultVideoZoomAtom, 0.5));
    expect(store.get(videoZoomAtom)).toBe(2);
    await loadFile(result, new File(["y"], "next.mp4"));
    expect(store.get(videoZoomAtom)).toBe(0.5);
    localStorage.removeItem("video.defaultZoom");
  });

  it("keeps the analysis rates used for loaded media until the next open", async () => {
    store.set(waveformDensityAtom, 50);
    store.set(spectrumQualityAtom, 15);
    const { result } = setup();
    const first = new File(["x"], "first.mp4");
    await loadFile(result, first);
    expect(decodeWaveform).toHaveBeenLastCalledWith(first, {
      peaksPerSecond: 50,
      spectrumColumnsPerSecond: 15,
    });
    act(() => store.set(waveformDensityAtom, 200));
    act(() => store.set(spectrumQualityAtom, 60));
    expect(result.current.analysisRates).toEqual({
      peaksPerSecond: 50,
      spectrumColumnsPerSecond: 15,
    });
    const second = new File(["x"], "second.mp4");
    await loadFile(result, second);
    expect(result.current.analysisRates).toEqual({
      peaksPerSecond: 200,
      spectrumColumnsPerSecond: 60,
    });
    expect(decodeWaveform).toHaveBeenLastCalledWith(second, {
      peaksPerSecond: 200,
      spectrumColumnsPerSecond: 60,
    });
    localStorage.removeItem("advanced.waveformDensity");
    localStorage.removeItem("timeline.spectrumQuality");
  });

  it("keeps playing and reports when the waveform cannot be decoded", async () => {
    vi.mocked(decodeWaveform).mockRejectedValue(new Error("unsupported"));
    const { result } = setup();
    await loadFile(result);

    expect(result.current.mediaUrl).toBe("blob:media-1");
    expect(result.current.peaks).toBeNull();
    expect(notifications.update).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "waveform",
        loading: false,
        message: expect.stringContaining("Waveform unavailable"),
      }),
    );
  });

  it("drops a slow decode that was superseded by a newer file", async () => {
    const first = deferred<ReturnType<typeof decoded>>();
    const second = deferred<ReturnType<typeof decoded>>();
    vi.mocked(decodeWaveform)
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    const { result } = setup();

    let firstLoad!: Promise<void>;
    act(() => {
      firstLoad = result.current.openMedia(new File(["a"], "a.mp4"));
    });
    act(() => {
      void result.current.openMedia(new File(["b"], "b.mp4"));
    });
    await act(async () => {
      second.resolve(decoded(0.9));
      await second.promise;
    });
    await act(async () => {
      first.resolve(decoded(0.1));
      await firstLoad;
    });

    expect(result.current.peaks).toEqual(Float32Array.of(0.9));
  });

  it("loads a file set in the pending media atom and clears it", async () => {
    const file = new File(["x"], "pending.mp4");
    store.set(pendingMediaFileAtom, file);
    const { result } = setup();

    await act(async () => {
      await Promise.resolve();
    });

    expect(result.current.mediaUrl).toBe("blob:media-1");
    expect(store.get(pendingMediaFileAtom)).toBeNull();
  });

  it("revokes the object URL when the screen unmounts", async () => {
    const { result, unmount } = setup();
    await loadFile(result);
    unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:media-1");
  });

  it("records the duration reported by the video and ignores non-finite values", () => {
    const { result } = setup();
    act(() =>
      result.current.handleLoadedMetadata({
        duration: 12.5,
      } as HTMLVideoElement),
    );
    expect(result.current.mediaDurationMs).toBe(12500);

    act(() =>
      result.current.handleLoadedMetadata({
        duration: NaN,
      } as HTMLVideoElement),
    );
    expect(result.current.mediaDurationMs).toBe(12500);
  });
});

describe("useMediaPlayback transport", () => {
  it("seeks the video and the playhead", async () => {
    const { result, video } = setup();
    await loadFile(result);
    act(() => result.current.seek(2500));
    expect(video.currentTime).toBe(2.5);
    expect(getPlayheadMs()).toBe(2500);
  });

  it("keeps frame stepping within the loaded media duration", async () => {
    store.set(frameRateAtom, 25);
    const { result, video } = setup();
    await loadFile(result);
    act(() =>
      result.current.handleLoadedMetadata({ duration: 2 } as HTMLVideoElement),
    );
    video.currentTime = 1.99;
    act(() => result.current.stepFrameBy(1));
    expect(video.currentTime).toBe(2);
    expect(getPlayheadMs()).toBe(2000);
    video.currentTime = 0;
    act(() => result.current.stepFrameBy(-1));
    expect(video.currentTime).toBe(0);
    expect(getPlayheadMs()).toBe(0);
  });

  it("moves only the playhead when no media is loaded", () => {
    const { result, video } = setup();
    act(() => result.current.seek(800));
    expect(video.currentTime).toBe(0);
    expect(getPlayheadMs()).toBe(800);
  });

  it("plays when paused and pauses when playing", async () => {
    const { result, video } = setup();
    await loadFile(result);

    act(() => result.current.togglePlayback());
    expect(video.play).toHaveBeenCalledTimes(1);

    video.paused = false;
    act(() => result.current.togglePlayback());
    expect(video.pause).toHaveBeenCalledTimes(1);
  });

  it("does nothing to toggle playback without media", () => {
    const { result, video } = setup();
    act(() => result.current.togglePlayback());
    expect(video.play).not.toHaveBeenCalled();
  });

  it("plays a subtitle and pauses once its end time is reached", async () => {
    const { result, video } = setup();
    await loadFile(result);

    act(() => result.current.playSubtitle({ start: 1000, end: 3000 }));
    expect(video.currentTime).toBe(1);
    expect(video.play).toHaveBeenCalledTimes(1);

    act(() =>
      result.current.handleTimeUpdate({
        ...video,
        currentTime: 2.9,
      } as unknown as HTMLVideoElement),
    );
    expect(video.pause).not.toHaveBeenCalled();

    act(() =>
      result.current.handleTimeUpdate({
        ...video,
        currentTime: 3,
      } as unknown as HTMLVideoElement),
    );
    expect(video.pause).toHaveBeenCalledTimes(1);
    expect(getPlayheadMs()).toBe(3000);

    act(() =>
      result.current.handleTimeUpdate({
        ...video,
        currentTime: 3.5,
      } as unknown as HTMLVideoElement),
    );
    expect(video.pause).toHaveBeenCalledTimes(1);
  });

  it("cancels the subtitle stop when the user seeks", async () => {
    const { result, video } = setup();
    await loadFile(result);
    act(() => result.current.playSubtitle({ start: 0, end: 1000 }));
    act(() => result.current.seek(0));
    act(() =>
      result.current.handleTimeUpdate({
        ...video,
        currentTime: 5,
      } as unknown as HTMLVideoElement),
    );
    expect(video.pause).not.toHaveBeenCalled();
  });

  it("steps one frame forward and back from the video position", async () => {
    store.set(frameRateAtom, 25);
    const { result, video } = setup(makeVideo(0.04));
    await loadFile(result);

    act(() => result.current.stepFrameBy(1));
    expect(video.pause).toHaveBeenCalledTimes(1);
    expect(video.currentTime).toBeCloseTo(0.08);

    video.currentTime = 0.04;
    act(() => result.current.stepFrameBy(-1));
    expect(video.currentTime).toBe(0);
  });

  it("advances on every repeated step at a fractional frame rate", async () => {
    store.set(frameRateAtom, 23.976);
    const { result, video } = setup(makeVideo(60));
    await loadFile(result);

    const times: number[] = [];
    for (let i = 0; i < 6; i++) {
      act(() => result.current.stepFrameBy(1));
      times.push(video.currentTime * 1000);
    }
    times.forEach((time, i) => {
      if (i > 0) expect(time).toBeGreaterThan(times[i - 1]);
    });
  });

  it("steps from the playhead when no media is loaded", () => {
    store.set(frameRateAtom, 25);
    setPlayheadMs(1000);
    const { result } = setup();
    act(() => result.current.stepFrameBy(1));
    expect(getPlayheadMs()).toBe(1040);
  });
});
