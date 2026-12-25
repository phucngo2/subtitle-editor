import { computeSpectrum } from "./spectrum";

/**
 * Runs the FFT off the UI thread. Receives mono samples and posts back the spectrum grid,
 * transferring its buffer instead of copying it.
 */
const scope = self as unknown as {
  onmessage: ((event: MessageEvent<SpectrumRequest>) => void) | null;
  postMessage: (message: Uint8Array, transfer: Transferable[]) => void;
};

export type SpectrumRequest = { samples: Float32Array; sampleRate: number };

scope.onmessage = (event) => {
  const { samples, sampleRate } = event.data;
  const spectrum = computeSpectrum([samples], sampleRate);
  scope.postMessage(spectrum, [spectrum.buffer]);
};
