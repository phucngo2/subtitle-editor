/** Spectrum columns per second. Each column is one short FFT, so this trades detail for decode time. */
export const SPECTRUM_COLUMNS_PER_SECOND = 30;
/** Log-spaced frequency bands from low (index 0) to high. */
export const SPECTRUM_BANDS = 48;

/** Heatmap stops from quiet to loud, as [position 0..1, r, g, b]. */
const HEATMAP_STOPS: [number, number, number, number][] = [
  [0, 20, 30, 110],
  [0.35, 30, 110, 255],
  [0.6, 0, 220, 230],
  [0.8, 180, 255, 80],
  [1, 255, 255, 60],
];

/**
 * RGB lookup for a 0..255 intensity: `SPECTRUM_PALETTE[v * 3]`, `+1` for green, `+2` for blue.
 * Quiet values are dark blue and loud values are yellow.
 */
export const SPECTRUM_PALETTE: Uint8Array = (() => {
  const palette = new Uint8Array(256 * 3);
  for (let v = 0; v < 256; v++) {
    const t = v / 255;
    let s = 0;
    while (s < HEATMAP_STOPS.length - 2 && t > HEATMAP_STOPS[s + 1][0]) s++;
    const [t0, r0, g0, b0] = HEATMAP_STOPS[s];
    const [t1, r1, g1, b1] = HEATMAP_STOPS[s + 1];
    const k = Math.min(1, Math.max(0, (t - t0) / (t1 - t0)));
    palette[v * 3] = Math.round(r0 + (r1 - r0) * k);
    palette[v * 3 + 1] = Math.round(g0 + (g1 - g0) * k);
    palette[v * 3 + 2] = Math.round(b0 + (b1 - b0) * k);
  }
  return palette;
})();

const FFT_SIZE = 1024;
const MIN_FREQ_HZ = 30;
const MAX_FREQ_HZ = 16000;
/** Magnitudes quieter than this (in dBFS) are drawn as empty. */
const FLOOR_DB = -80;

/** In-place iterative radix-2 FFT. `cosT`/`sinT` hold the twiddle table for `re.length`. */
const fft = (
  re: Float64Array,
  im: Float64Array,
  cosT: Float64Array,
  sinT: Float64Array,
) => {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1;
    const step = n / size;
    for (let start = 0; start < n; start += size) {
      for (let k = 0; k < half; k++) {
        const wr = cosT[k * step];
        const wi = -sinT[k * step];
        const a = start + k;
        const b = a + half;
        const tr = re[b] * wr - im[b] * wi;
        const ti = re[b] * wi + im[b] * wr;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
      }
    }
  }
};

/**
 * Builds a frequency-by-time intensity grid from the audio. Result layout is
 * `column * SPECTRUM_BANDS + band`, each value 0..255 where 255 is full scale.
 * Channels are averaged to mono before analysis.
 */
export const computeSpectrum = (
  channels: ArrayLike<number>[],
  sampleRate: number,
  columnsPerSecond = SPECTRUM_COLUMNS_PER_SECOND,
  bands = SPECTRUM_BANDS,
): Uint8Array => {
  const length = channels[0]?.length ?? 0;
  const columns = Math.ceil((length / sampleRate) * columnsPerSecond);
  const out = new Uint8Array(columns * bands);
  if (columns === 0) return out;

  const half = FFT_SIZE / 2;
  const hann = new Float64Array(FFT_SIZE);
  for (let i = 0; i < FFT_SIZE; i++) {
    hann[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / FFT_SIZE);
  }
  const cosT = new Float64Array(half);
  const sinT = new Float64Array(half);
  for (let k = 0; k < half; k++) {
    cosT[k] = Math.cos((2 * Math.PI * k) / FFT_SIZE);
    sinT[k] = Math.sin((2 * Math.PI * k) / FFT_SIZE);
  }

  // Band edges as FFT bin indexes. Every band covers at least one bin so low bands are never empty.
  const binHz = sampleRate / FFT_SIZE;
  const topHz = Math.min(MAX_FREQ_HZ, sampleRate / 2);
  const edges = new Int32Array(bands + 1);
  for (let b = 0; b <= bands; b++) {
    const hz = MIN_FREQ_HZ * (topHz / MIN_FREQ_HZ) ** (b / bands);
    edges[b] = Math.min(half, Math.round(hz / binHz));
  }

  const re = new Float64Array(FFT_SIZE);
  const im = new Float64Array(FFT_SIZE);
  // A full-scale sine has a bin magnitude of FFT_SIZE / 4 with a Hann window, so this scales it back to 1.
  const scale = 4 / FFT_SIZE;
  const channelCount = channels.length;

  for (let col = 0; col < columns; col++) {
    const start = Math.round((col * sampleRate) / columnsPerSecond) - half;
    for (let i = 0; i < FFT_SIZE; i++) {
      const idx = start + i;
      let sample = 0;
      if (idx >= 0 && idx < length) {
        for (const channel of channels) sample += channel[idx];
        sample /= channelCount;
      }
      re[i] = sample * hann[i];
      im[i] = 0;
    }
    fft(re, im, cosT, sinT);

    for (let b = 0; b < bands; b++) {
      const lo = edges[b];
      const hi = Math.max(edges[b + 1], lo + 1);
      let peak = 0;
      for (let k = lo; k < hi && k <= half; k++) {
        const magnitude = Math.hypot(re[k], im[k]) * scale;
        if (magnitude > peak) peak = magnitude;
      }
      const db = 20 * Math.log10(peak + 1e-12);
      const intensity = Math.min(1, Math.max(0, (db - FLOOR_DB) / -FLOOR_DB));
      out[col * bands + b] = Math.round(intensity * 255);
    }
  }
  return out;
};

/**
 * Fits the spectrum grid to exactly `durationMs` of timeline, the same way peaks are fitted:
 * extra columns are cut and missing columns are left silent.
 */
export const fitSpectrumToDuration = (
  spectrum: Uint8Array,
  durationMs: number,
  columnsPerSecond = SPECTRUM_COLUMNS_PER_SECOND,
  bands = SPECTRUM_BANDS,
): Uint8Array => {
  if (durationMs <= 0) return spectrum;
  const columns = Math.ceil((durationMs / 1000) * columnsPerSecond);
  const fitted = new Uint8Array(columns * bands);
  fitted.set(spectrum.subarray(0, Math.min(fitted.length, spectrum.length)));
  return fitted;
};
