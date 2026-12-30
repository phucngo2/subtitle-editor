import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearDecodedAudioCache,
  createSilentWav,
  decodeMonoSamples,
  decodeWaveform,
} from "@/modules/media/utils/media";
import { computeSpectrumInWorker } from "@/modules/timeline/utils/spectrumWorkerClient";

vi.mock("@/modules/timeline/utils/spectrumWorkerClient", () => ({
  computeSpectrumInWorker: vi.fn(),
}));

type FakeBuffer = {
  numberOfChannels: number;
  sampleRate: number;
  duration: number;
  getChannelData: (channel: number) => Float32Array;
};

const makeFile = (arrayBuffer: () => Promise<ArrayBuffer>) =>
  ({ arrayBuffer }) as unknown as File;

const okFile = () => makeFile(async () => new ArrayBuffer(8));

const stubAudioContext = (decode: () => Promise<FakeBuffer>) => {
  const close = vi.fn(async () => {});
  const decodeAudioData = vi.fn(decode);
  class FakeAudioContext {
    decodeAudioData = decodeAudioData;
    close = close;
  }
  vi.stubGlobal("AudioContext", FakeAudioContext);
  return { close, decodeAudioData };
};

const mono = (samples: number[], sampleRate = 8000): FakeBuffer => ({
  numberOfChannels: 1,
  sampleRate,
  duration: samples.length / sampleRate,
  getChannelData: () => new Float32Array(samples),
});

beforeEach(() => {
  clearDecodedAudioCache();
  vi.mocked(computeSpectrumInWorker).mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("decodeWaveform failure paths", () => {
  it("rejects and closes the context when the file cannot be read", async () => {
    const { close, decodeAudioData } = stubAudioContext(async () => mono([0]));
    const unreadable = makeFile(async () => {
      throw new DOMException("The file could not be read", "NotReadableError");
    });

    await expect(decodeWaveform(unreadable)).rejects.toThrow(
      "The file could not be read",
    );
    expect(decodeAudioData).not.toHaveBeenCalled();
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("falls back to an empty spectrum when the spectrum worker fails", async () => {
    stubAudioContext(async () => mono(new Array(800).fill(0.5), 8000));
    vi.mocked(computeSpectrumInWorker).mockRejectedValue(
      new Error("worker crashed"),
    );

    const decoded = await decodeWaveform(okFile());

    expect(decoded.spectrum).toHaveLength(0);
    expect(decoded.peaks.length).toBeGreaterThan(0);
    expect(decoded.durationMs).toBeCloseTo(100);
  });

  it("passes a mono mix of every channel to the spectrum worker", async () => {
    stubAudioContext(async () => ({
      numberOfChannels: 2,
      sampleRate: 1000,
      duration: 1,
      getChannelData: (channel) =>
        channel === 0
          ? new Float32Array([1, 1, 1, 1])
          : new Float32Array([0, 0, 0, 0]),
    }));
    vi.mocked(computeSpectrumInWorker).mockResolvedValue(new Uint8Array(0));

    await decodeWaveform(okFile());

    const [samples, rate, columns] = vi.mocked(computeSpectrumInWorker).mock
      .calls[0];
    expect(Array.from(samples)).toEqual([0.5, 0.5, 0.5, 0.5]);
    expect(rate).toBe(1000);
    expect(columns).toBeGreaterThan(0);
  });
});

describe("decodeMonoSamples", () => {
  it("mixes stereo to mono, then resamples to 8 kHz 16-bit PCM", async () => {
    stubAudioContext(async () => ({
      numberOfChannels: 2,
      sampleRate: 8000,
      duration: 4 / 8000,
      getChannelData: (channel) =>
        channel === 0
          ? new Float32Array([1, 0.5, 0, -1])
          : new Float32Array([0, 0.5, 0, -0.0]),
    }));

    const samples = await decodeMonoSamples(okFile());

    // Mono is [0.5, 0.5, 0, -0.5]. Scaling by 32767 and rounding half up gives -16383 for -0.5.
    expect(Array.from(samples)).toEqual([16384, 16384, 0, -16383]);
  });

  it("halves the sample count when the source is 16 kHz", async () => {
    stubAudioContext(async () => mono(new Array(160).fill(0.25), 16000));

    const samples = await decodeMonoSamples(okFile());

    expect(samples).toHaveLength(80);
    expect(samples[0]).toBe(Math.round(0.25 * 32767));
  });

  it("clamps out-of-range floats to the int16 bounds", async () => {
    stubAudioContext(async () => mono([2, -2], 8000));

    const samples = await decodeMonoSamples(okFile());

    expect(samples[0]).toBe(32767);
    expect(samples[1]).toBe(-32768);
  });

  it("returns an empty array for audio with no samples", async () => {
    stubAudioContext(async () => mono([], 8000));

    expect(await decodeMonoSamples(okFile())).toHaveLength(0);
  });

  it("decodes a file once and reuses the result", async () => {
    const { decodeAudioData } = stubAudioContext(async () => mono([0.1], 8000));
    const file = okFile();

    const first = await decodeMonoSamples(file);
    const second = await decodeMonoSamples(file);

    expect(second).toBe(first);
    expect(decodeAudioData).toHaveBeenCalledTimes(1);
  });

  it("decodes again after clearDecodedAudioCache", async () => {
    const { decodeAudioData } = stubAudioContext(async () => mono([0.1], 8000));
    const file = okFile();

    await decodeMonoSamples(file);
    clearDecodedAudioCache();
    await decodeMonoSamples(file);

    expect(decodeAudioData).toHaveBeenCalledTimes(2);
  });

  it("does not cache a failed decode, so the next call retries", async () => {
    let attempts = 0;
    const { decodeAudioData } = stubAudioContext(async () => {
      attempts++;
      if (attempts === 1) throw new Error("transient failure");
      return mono([0.1], 8000);
    });
    const file = okFile();

    await expect(decodeMonoSamples(file)).rejects.toThrow("transient failure");
    await expect(decodeMonoSamples(file)).resolves.toHaveLength(1);
    expect(decodeAudioData).toHaveBeenCalledTimes(2);
  });
});

describe("createSilentWav", () => {
  it("writes a valid 8 kHz mono 8-bit header and silent midpoint data", async () => {
    const blob = createSilentWav(1000);
    expect(blob.type).toBe("audio/wav");

    const bytes = new Uint8Array(await blob.arrayBuffer());
    const view = new DataView(bytes.buffer);
    const text = (offset: number) =>
      String.fromCharCode(...bytes.slice(offset, offset + 4));

    expect(text(0)).toBe("RIFF");
    expect(text(8)).toBe("WAVE");
    expect(text(36)).toBe("data");
    expect(view.getUint32(24, true)).toBe(8000);
    expect(view.getUint16(34, true)).toBe(8);
    expect(view.getUint32(40, true)).toBe(8000);
    expect(bytes.length).toBe(44 + 8000);
    expect(bytes[44]).toBe(128);
    expect(view.getUint32(4, true)).toBe(36 + 8000);
  });

  it("always writes at least one sample, even for a zero duration", async () => {
    const bytes = new Uint8Array(await createSilentWav(0).arrayBuffer());
    expect(bytes.length).toBe(45);
  });
});
