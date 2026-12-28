import {
  computePeaks,
  PEAKS_PER_SECOND,
} from "@/modules/timeline/utils/timeline";
import { computeSpectrumInWorker } from "@/modules/timeline/utils/spectrumWorkerClient";
import { SPECTRUM_COLUMNS_PER_SECOND } from "@/modules/timeline/utils/spectrum";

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

/**
 * The size the picture is shown at. The editor sets `data-display-width` and `data-display-height`
 * on the video for an aspect ratio override, audio-only media or a dummy video; otherwise it is the
 * intrinsic size.
 */
export const videoDisplaySize = (video: HTMLVideoElement) => {
  const width = Number(video.dataset.displayWidth);
  const height = Number(video.dataset.displayHeight);
  return width > 0 && height > 0
    ? { width, height }
    : { width: video.videoWidth, height: video.videoHeight };
};

/** Sample rate of generated silent tracks. Low, since only the duration matters. */
const SILENT_SAMPLE_RATE = 8000;

/** A silent 8-bit mono WAV file. It gives a dummy video a playable time base. */
export const createSilentWav = (durationMs: number): Blob => {
  const samples = Math.max(
    1,
    Math.round((durationMs / 1000) * SILENT_SAMPLE_RATE),
  );
  const header = new DataView(new ArrayBuffer(44));
  const writeText = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++)
      header.setUint8(offset + i, text.charCodeAt(i));
  };
  writeText(0, "RIFF");
  header.setUint32(4, 36 + samples, true);
  writeText(8, "WAVE");
  writeText(12, "fmt ");
  header.setUint32(16, 16, true);
  header.setUint16(20, 1, true); // PCM
  header.setUint16(22, 1, true); // mono
  header.setUint32(24, SILENT_SAMPLE_RATE, true);
  header.setUint32(28, SILENT_SAMPLE_RATE, true); // bytes per second
  header.setUint16(32, 1, true); // block align
  header.setUint16(34, 8, true); // bits per sample
  writeText(36, "data");
  header.setUint32(40, samples, true);
  // 8-bit PCM is unsigned, so silence is the midpoint 128.
  const data = new Uint8Array(samples).fill(128);
  return new Blob([header.buffer, data], { type: "audio/wav" });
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
export const decodeWaveform = async (
  file: File,
  options = {
    peaksPerSecond: PEAKS_PER_SECOND,
    spectrumColumnsPerSecond: SPECTRUM_COLUMNS_PER_SECOND,
  },
): Promise<DecodedMedia> => {
  const context = new AudioContext();
  try {
    const buffer = await context.decodeAudioData(await file.arrayBuffer());
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) =>
      buffer.getChannelData(i),
    );
    const peaks = computePeaks(
      channels,
      buffer.sampleRate,
      options.peaksPerSecond,
    );
    // The worker takes ownership of the mono copy, so the peaks above must be computed first.
    // A failed spectrum leaves the waveform working, with an empty spectrum.
    const spectrum = await computeSpectrumInWorker(
      mixToMono(channels),
      buffer.sampleRate,
      options.spectrumColumnsPerSecond,
    ).catch(() => new Uint8Array(0));
    return { peaks, spectrum, durationMs: buffer.duration * 1000 };
  } finally {
    await context.close();
  }
};
