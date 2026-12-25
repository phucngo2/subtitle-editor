import { computePeaks, PEAKS_PER_SECOND } from "./timeline";
import { computeSpectrumInWorker } from "./spectrumWorkerClient";

export type DecodedMedia = {
  /** Waveform peaks, one value per 1/PEAKS_PER_SECOND second. */
  peaks: Float32Array;
  /** Frequency-by-time grid, see computeSpectrum. */
  spectrum: Uint8Array;
  durationMs: number;
};

/** Matches object-fit: contain so subtitles stay inside the picture, not its black bars. */
export const getVideoViewport = (
  width: number,
  height: number,
  videoWidth: number,
  videoHeight: number,
) => {
  if (width <= 0 || height <= 0 || videoWidth <= 0 || videoHeight <= 0)
    return null;
  const scale = Math.min(width / videoWidth, height / videoHeight);
  const pictureWidth = videoWidth * scale;
  const pictureHeight = videoHeight * scale;
  return {
    width: pictureWidth,
    height: pictureHeight,
    left: (width - pictureWidth) / 2,
    top: (height - pictureHeight) / 2,
  };
};

/** Averages all channels into one array. */
const mixToMono = (channels: Float32Array[]): Float32Array => {
  const length = channels[0]?.length ?? 0;
  const mono = new Float32Array(length);
  for (const channel of channels) {
    for (let i = 0; i < length; i++) mono[i] += channel[i];
  }
  if (channels.length > 1) {
    for (let i = 0; i < length; i++) mono[i] /= channels.length;
  }
  return mono;
};

/** Decodes the audio track of a video or audio file with Web Audio. */
export const decodeWaveform = async (file: File): Promise<DecodedMedia> => {
  const context = new AudioContext();
  try {
    const buffer = await context.decodeAudioData(await file.arrayBuffer());
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) =>
      buffer.getChannelData(i),
    );
    const peaks = computePeaks(channels, buffer.sampleRate, PEAKS_PER_SECOND);
    // The worker takes ownership of the mono copy, so the peaks above must be computed first.
    // A failed spectrum leaves the waveform working, with an empty spectrum.
    const spectrum = await computeSpectrumInWorker(
      mixToMono(channels),
      buffer.sampleRate,
    ).catch(() => new Uint8Array(0));
    return { peaks, spectrum, durationMs: buffer.duration * 1000 };
  } finally {
    await context.close();
  }
};
