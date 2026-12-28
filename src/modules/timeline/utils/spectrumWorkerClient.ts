import { computeSpectrum, SPECTRUM_COLUMNS_PER_SECOND } from "./spectrum";
import type { SpectrumRequest } from "./spectrum.worker";

/**
 * Computes the spectrum on a module worker so long files do not freeze the UI.
 * `samples` is transferred to the worker, so the caller must not use it afterwards.
 * Without Worker support it runs on the calling thread instead.
 */
export const computeSpectrumInWorker = (
  samples: Float32Array,
  sampleRate: number,
  columnsPerSecond = SPECTRUM_COLUMNS_PER_SECOND,
): Promise<Uint8Array> => {
  if (typeof Worker === "undefined") {
    return Promise.resolve(
      computeSpectrum([samples], sampleRate, columnsPerSecond),
    );
  }
  return new Promise((resolve, reject) => {
    const worker = new Worker(
      new URL("./spectrum.worker.ts", import.meta.url),
      {
        type: "module",
      },
    );
    worker.onmessage = (event: MessageEvent<Uint8Array>) => {
      worker.terminate();
      resolve(event.data);
    };
    worker.onerror = (event) => {
      worker.terminate();
      reject(new Error(event.message || "Spectrum worker failed"));
    };
    const request: SpectrumRequest = { samples, sampleRate, columnsPerSecond };
    worker.postMessage(request, [samples.buffer]);
  });
};
