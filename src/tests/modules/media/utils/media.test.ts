import { afterEach, describe, expect, it, vi } from "vitest";
import { decodeWaveform, getVideoViewport } from "@/modules/media/utils/media";

describe("getVideoViewport", () => {
  it("letterboxes a wide video inside a tall container", () => {
    // 1920x1080 scaled to fit 800px wide: 800x450, centred vertically.
    expect(getVideoViewport(800, 800, 1920, 1080)).toEqual({
      width: 800,
      height: 450,
      left: 0,
      top: 175,
    });
  });

  it("pillarboxes a tall video inside a wide container", () => {
    const viewport = getVideoViewport(800, 400, 480, 960);
    expect(viewport?.height).toBe(400);
    expect(viewport?.width).toBeCloseTo(200);
    expect(viewport?.left).toBeCloseTo(300);
    expect(viewport?.top).toBe(0);
  });

  it("returns null until both the container and the video have a size", () => {
    expect(getVideoViewport(0, 400, 1920, 1080)).toBeNull();
    expect(getVideoViewport(800, 400, 0, 0)).toBeNull();
  });
});

type FakeBuffer = {
  numberOfChannels: number;
  sampleRate: number;
  duration: number;
  getChannelData: (channel: number) => Float32Array;
};

const stubAudioContext = (
  decode: () => Promise<FakeBuffer>,
): { close: ReturnType<typeof vi.fn> } => {
  const close = vi.fn(async () => {});
  class FakeAudioContext {
    decodeAudioData = vi.fn(decode);
    close = close;
  }
  vi.stubGlobal("AudioContext", FakeAudioContext);
  return { close };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("decodeWaveform", () => {
  const fakeFile = {
    arrayBuffer: async () => new ArrayBuffer(8),
  } as unknown as File;

  it("returns peaks and duration in milliseconds, then closes the audio context", async () => {
    const samples = new Float32Array(200).map((_, i) =>
      i % 2 === 0 ? 0.5 : -0.25,
    );
    const { close } = stubAudioContext(async () => ({
      numberOfChannels: 1,
      sampleRate: 100,
      duration: 2,
      getChannelData: () => samples,
    }));

    const decoded = await decodeWaveform(fakeFile);

    expect(decoded.durationMs).toBe(2000);
    expect(decoded.peaks.length).toBeGreaterThan(0);
    expect(decoded.peaks[0]).toBeCloseTo(0.5);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("uses configured peak and spectrum sampling rates", async () => {
    vi.stubGlobal("Worker", undefined);
    stubAudioContext(async () => ({
      numberOfChannels: 1,
      sampleRate: 1000,
      duration: 2,
      getChannelData: () => new Float32Array(2000),
    }));
    const decoded = await decodeWaveform(fakeFile, {
      peaksPerSecond: 50,
      spectrumColumnsPerSecond: 15,
    });
    expect(decoded.peaks).toHaveLength(100);
    expect(decoded.spectrum).toHaveLength(30 * 48);
  });

  it("still closes the audio context and rethrows when decoding fails", async () => {
    const { close } = stubAudioContext(async () => {
      throw new Error("unsupported format");
    });

    await expect(decodeWaveform(fakeFile)).rejects.toThrow(
      "unsupported format",
    );
    expect(close).toHaveBeenCalledTimes(1);
  });
});
