import { computePeaks, PEAKS_PER_SECOND } from "./timeline";

export type DecodedMedia = {
  /** Waveform peaks, one value per 1/PEAKS_PER_SECOND second. */
  peaks: Float32Array;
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

/** Decodes the audio track of a video or audio file with Web Audio. */
export const decodeWaveform = async (file: File): Promise<DecodedMedia> => {
  const context = new AudioContext();
  try {
    const buffer = await context.decodeAudioData(await file.arrayBuffer());
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) =>
      buffer.getChannelData(i),
    );
    return {
      peaks: computePeaks(channels, buffer.sampleRate, PEAKS_PER_SECOND),
      durationMs: buffer.duration * 1000,
    };
  } finally {
    await context.close();
  }
};
