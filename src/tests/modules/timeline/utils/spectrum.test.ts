import { describe, expect, it, vi, afterEach } from "vitest";
import {
  computeSpectrum,
  fitSpectrumToDuration,
  SPECTRUM_BANDS,
} from "@/modules/timeline/utils/spectrum";
import { computeSpectrumInWorker } from "@/modules/timeline/utils/spectrumWorkerClient";

const SAMPLE_RATE = 16000;

const sine = (hz: number, seconds: number) =>
  Float32Array.from({ length: SAMPLE_RATE * seconds }, (_, i) =>
    Math.sin((2 * Math.PI * hz * i) / SAMPLE_RATE),
  );

/** Index of the loudest band in the middle of the grid. */
const loudestBand = (spectrum: Uint8Array) => {
  const columns = spectrum.length / SPECTRUM_BANDS;
  const column = Math.floor(columns / 2);
  const bands = Array.from(
    spectrum.subarray(column * SPECTRUM_BANDS, (column + 1) * SPECTRUM_BANDS),
  );
  return bands.indexOf(Math.max(...bands));
};

describe("computeSpectrum", () => {
  it("puts a low tone in a lower band than a high tone", () => {
    const low = computeSpectrum([sine(300, 1)], SAMPLE_RATE);
    const high = computeSpectrum([sine(4000, 1)], SAMPLE_RATE);
    expect(loudestBand(low)).toBeLessThan(loudestBand(high));
  });

  it("returns silence for silent audio", () => {
    const silence = new Float32Array(SAMPLE_RATE);
    const spectrum = computeSpectrum([silence], SAMPLE_RATE);
    expect(spectrum.every((value) => value === 0)).toBe(true);
  });
});

describe("fitSpectrumToDuration", () => {
  it("pads missing columns with silence", () => {
    const spectrum = new Uint8Array(SPECTRUM_BANDS).fill(200);
    const fitted = fitSpectrumToDuration(spectrum, 2000, 30);
    expect(fitted.length).toBe(60 * SPECTRUM_BANDS);
    expect(fitted[0]).toBe(200);
    expect(fitted[fitted.length - 1]).toBe(0);
  });
});

describe("computeSpectrumInWorker", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("resolves with the worker's result and shuts the worker down", async () => {
    const result = new Uint8Array([1, 2, 3]);
    const terminate = vi.fn();
    const sent = vi.fn();
    class FakeWorker {
      onmessage: ((event: MessageEvent) => void) | null = null;
      onerror: ((event: ErrorEvent) => void) | null = null;
      postMessage = vi.fn((request: unknown) => {
        sent(request);
        queueMicrotask(() =>
          this.onmessage?.({ data: result } as MessageEvent),
        );
      });
      terminate = terminate;
    }
    vi.stubGlobal("Worker", FakeWorker);

    await expect(
      computeSpectrumInWorker(new Float32Array(8), 16000, 60),
    ).resolves.toEqual(result);
    expect(sent).toHaveBeenCalledWith(
      expect.objectContaining({ sampleRate: 16000, columnsPerSecond: 60 }),
    );
    expect(terminate).toHaveBeenCalledTimes(1);
  });
});
