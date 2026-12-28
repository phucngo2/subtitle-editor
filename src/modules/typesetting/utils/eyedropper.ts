import {
  getVideoViewport,
  videoDisplaySize,
} from "@/modules/media/utils/media";
import { pointerToVideoPixel, rgbToHex, type Rgb } from "./colorSpace";

/**
 * Reads the video pixel under a pointer. Draws the current frame to an offscreen canvas, so it works
 * only for same-origin media (object URLs). Returns null outside the picture.
 */
export const sampleVideoColor = (
  video: HTMLVideoElement,
  clientX: number,
  clientY: number,
): string | null => {
  const { videoWidth, videoHeight } = video;
  // Audio-only media and dummy videos have no pixels to sample.
  if (videoWidth <= 0 || videoHeight <= 0) return null;
  const rect = video.getBoundingClientRect();
  // The picture is laid out at its display size, which an aspect override can stretch.
  const display = videoDisplaySize(video);
  const picture = getVideoViewport(
    rect.width,
    rect.height,
    display.width,
    display.height,
  );
  if (!picture) return null;
  const pixel = pointerToVideoPixel(
    clientX,
    clientY,
    rect,
    picture,
    videoWidth,
    videoHeight,
  );
  if (!pixel) return null;

  const canvas = document.createElement("canvas");
  canvas.width = videoWidth;
  canvas.height = videoHeight;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(video, 0, 0, videoWidth, videoHeight);
  const [r, g, b] = context.getImageData(pixel.x, pixel.y, 1, 1).data;
  const rgb: Rgb = { r, g, b };
  return rgbToHex(rgb);
};
