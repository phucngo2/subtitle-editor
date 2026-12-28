import { clamp } from "@/utils/math";

export const MIN_PX_PER_SECOND = 10;
export const MAX_PX_PER_SECOND = 1200;
export const DEFAULT_PX_PER_SECOND = 60;
/** Waveform resolution: one peak value per this many seconds of audio. */
export const PEAKS_PER_SECOND = 100;
/** Shortest allowed subtitle when dragging its edges. */
export const MIN_SUBTITLE_MS = 10;

export type DragMode = "move" | "start" | "end";

export const clampZoom = (
  pxPerSecond: number,
  minPxPerSecond = MIN_PX_PER_SECOND,
): number => {
  return clamp(pxPerSecond, minPxPerSecond, MAX_PX_PER_SECOND);
};

/** The zoom at which the whole timeline just fits the viewport. Zooming out further would show empty space. */
export const fitZoom = (viewportPx: number, durationMs: number): number => {
  if (viewportPx <= 0 || durationMs <= 0) return MIN_PX_PER_SECOND;
  return clamp(
    viewportPx / (durationMs / 1000),
    MIN_PX_PER_SECOND,
    MAX_PX_PER_SECOND,
  );
};

export const msToPx = (ms: number, pxPerSecond: number): number => {
  return (ms / 1000) * pxPerSecond;
};

export const pxToMs = (px: number, pxPerSecond: number): number => {
  return (px / pxPerSecond) * 1000;
};

/** Index of the first time at or after `ms` in the sorted `times`. */
const lowerBound = (times: readonly number[], ms: number): number => {
  let low = 0;
  let high = times.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (times[mid] < ms) low = mid + 1;
    else high = mid;
  }
  return low;
};

/** Nearest time in the sorted `times` to `ms`, or `ms` unchanged when there are none. */
export const nearestFrameTime = (
  ms: number,
  times: readonly number[],
): number => {
  if (times.length === 0) return ms;
  const index = lowerBound(times, ms);
  const after = times[Math.min(index, times.length - 1)];
  const before = times[Math.max(index - 1, 0)];
  return ms - before <= after - ms ? before : after;
};

/**
 * Rounds `ms` to a video frame. Uses the real frame times when there are any (VFR video),
 * otherwise the constant frame grid at `fps`.
 */
export const snapToFrame = (
  ms: number,
  fps: number,
  frameTimes: readonly number[] = [],
): number => {
  if (frameTimes.length > 0) return nearestFrameTime(ms, frameTimes);
  return Math.round((ms * fps) / 1000) * (1000 / fps);
};

/**
 * Moves the dragged edge(s) of a range onto frame boundaries within `[0, durationMs]`.
 * Keeps the minimum subtitle length, so an edge may sit one frame off its boundary there.
 */
export const quantizeRange = (
  range: { start: number; end: number },
  mode: DragMode,
  fps: number,
  durationMs: number,
  frameTimes: readonly number[] = [],
): { start: number; end: number } => {
  const toFrame = (ms: number) =>
    clamp(snapToFrame(ms, fps, frameTimes), 0, durationMs);
  const { start, end } = range;
  if (mode === "start") {
    return {
      start: Math.min(toFrame(start), end - MIN_SUBTITLE_MS),
      end,
    };
  }
  if (mode === "end") {
    return { start, end: Math.max(toFrame(end), start + MIN_SUBTITLE_MS) };
  }
  const newStart = toFrame(start);
  return { start: newStart, end: Math.max(newStart, toFrame(end)) };
};

/**
 * Times are stored in whole milliseconds, so a frame time can come back up to half a millisecond off.
 * Within this many frames of a boundary, the position counts as sitting on that frame.
 */
const ON_FRAME_TOLERANCE = 0.05;

/** Returns the time of the next or previous frame boundary from `ms`, never before 0. */
export const stepFrame = (
  ms: number,
  fps: number,
  direction: 1 | -1,
): number => {
  const position = (ms * fps) / 1000;
  const nearest = Math.round(position);
  const onFrame = Math.abs(position - nearest) < ON_FRAME_TOLERANCE;
  const frame = onFrame
    ? nearest + direction
    : direction > 0
      ? Math.floor(position) + 1
      : Math.ceil(position) - 1;
  return Math.max(0, Math.round((frame * 1000) / fps));
};

/** Frame times from a file are whole milliseconds at best, so this much slack counts as the same frame. */
const FRAME_TIME_EPSILON_MS = 0.5;

/**
 * Returns the next or previous frame time from a sorted list of real frame times, or `null` when
 * there is none in that direction. Unlike `stepFrame`, the gaps can be uneven (variable frame rate).
 */
export const stepFrameInTimes = (
  times: readonly number[],
  ms: number,
  direction: 1 | -1,
): number | null => {
  if (direction > 0) {
    return times.find((time) => time > ms + FRAME_TIME_EPSILON_MS) ?? null;
  }
  for (let index = times.length - 1; index >= 0; index -= 1) {
    if (times[index] < ms - FRAME_TIME_EPSILON_MS) return times[index];
  }
  return null;
};

const RULER_STEPS_MS = [
  100, 200, 500, 1000, 2000, 5000, 10000, 15000, 30000, 60000, 120000, 300000,
  600000, 1800000, 3600000,
];
const MIN_RULER_LABEL_PX = 80;

/** Smallest "nice" tick interval whose labels keep at least `MIN_RULER_LABEL_PX` between them. */
export const rulerStepMs = (pxPerSecond: number): number => {
  return (
    RULER_STEPS_MS.find(
      (step) => (step / 1000) * pxPerSecond >= MIN_RULER_LABEL_PX,
    ) ?? RULER_STEPS_MS[RULER_STEPS_MS.length - 1]
  );
};

const MIN_MINOR_TICK_PX = 4;

/**
 * Spacing of the unlabeled ticks between labeled ones (`divisions` intervals per label), or `null`
 * when those ticks would be too tight to read.
 */
export const rulerMinorStepMs = (
  stepMs: number,
  pxPerSecond: number,
  divisions: number,
): number | null => {
  const minor = stepMs / divisions;
  return (minor / 1000) * pxPerSecond >= MIN_MINOR_TICK_PX ? minor : null;
};

/**
 * Real frame times within `[fromMs, toMs]` for ruler ticks, or an empty list when the frames are
 * too close together to draw. Frame spacing is the average over the whole video.
 */
export const frameTicksBetween = (
  times: readonly number[],
  fromMs: number,
  toMs: number,
  pxPerSecond: number,
): number[] => {
  if (times.length < 2) return [];
  const spacingMs = (times[times.length - 1] - times[0]) / (times.length - 1);
  if (msToPx(spacingMs, pxPerSecond) < MIN_MINOR_TICK_PX) return [];
  const ticks: number[] = [];
  for (let i = lowerBound(times, fromMs); i < times.length; i += 1) {
    if (times[i] > toMs) break;
    ticks.push(times[i]);
  }
  return ticks;
};

/** Formats a ruler label as `m:ss`, adding `.mmm` milliseconds when the tick interval is under one second. */
export const formatRulerLabel = (ms: number, stepMs: number): string => {
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const clock =
    hours > 0
      ? `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
      : `${minutes}:${String(seconds).padStart(2, "0")}`;
  if (stepMs >= 1000) return clock;
  const millis = Math.floor(ms % 1000);
  return `${clock}.${String(millis).padStart(3, "0")}`;
};

/** Returns the new timing for a subtitle dragged by `deltaMs` within `[0, durationMs]`. */
export const applyDrag = (
  range: { start: number; end: number },
  mode: DragMode,
  deltaMs: number,
  durationMs: number,
): { start: number; end: number } => {
  const { start, end } = range;
  if (mode === "move") {
    const length = end - start;
    const newStart = clamp(
      start + deltaMs,
      0,
      Math.max(0, durationMs - length),
    );
    return { start: newStart, end: newStart + length };
  }
  if (mode === "start") {
    return { start: clamp(start + deltaMs, 0, end - MIN_SUBTITLE_MS), end };
  }
  return {
    start,
    end: clamp(end + deltaMs, start + MIN_SUBTITLE_MS, durationMs),
  };
};

/**
 * Pulls the dragged edge(s) onto the nearest candidate time within `thresholdMs`. A move snaps whichever edge
 * is closer to a candidate and shifts the whole range by that amount. Edges never cross the minimum length.
 */
export const snapRange = (
  range: { start: number; end: number },
  mode: DragMode,
  candidates: number[],
  thresholdMs: number,
): { start: number; end: number } => {
  const nearest = (ms: number): number | null => {
    let best: number | null = null;
    let bestDistance = thresholdMs;
    for (const candidate of candidates) {
      const distance = Math.abs(candidate - ms);
      if (distance <= bestDistance) {
        best = candidate;
        bestDistance = distance;
      }
    }
    return best;
  };
  const { start, end } = range;
  if (mode === "start") {
    const target = nearest(start);
    return target === null
      ? range
      : { start: Math.min(target, end - MIN_SUBTITLE_MS), end };
  }
  if (mode === "end") {
    const target = nearest(end);
    return target === null
      ? range
      : { start, end: Math.max(target, start + MIN_SUBTITLE_MS) };
  }
  const startTarget = nearest(start);
  const endTarget = nearest(end);
  const startDelta = startTarget === null ? null : startTarget - start;
  const endDelta = endTarget === null ? null : endTarget - end;
  let delta: number | null = null;
  if (startDelta !== null && endDelta !== null)
    delta = Math.abs(startDelta) <= Math.abs(endDelta) ? startDelta : endDelta;
  else delta = startDelta ?? endDelta;
  if (delta === null || delta === 0) return range;
  return { start: start + delta, end: end + delta };
};

/**
 * Fits peaks to exactly `durationMs` of timeline: longer audio is cut and shorter audio is
 * padded with silence, so waveform time matches the media time the ruler and blocks use.
 */
export const fitPeaksToDuration = (
  peaks: Float32Array,
  durationMs: number,
  peaksPerSecond: number,
): Float32Array => {
  if (durationMs <= 0) return peaks;
  const count = Math.ceil((durationMs / 1000) * peaksPerSecond);
  const fitted = new Float32Array(count);
  fitted.set(peaks.subarray(0, Math.min(count, peaks.length)));
  return fitted;
};

/** Width of the band at each scroll edge where the pointer starts auto-scrolling the timeline. */
export const EDGE_SCROLL_MARGIN_PX = 48;
export const EDGE_SCROLL_MAX_PX = 24;

/**
 * Scroll step per frame for a pointer held near the timeline edge.
 * Negative scrolls left, positive scrolls right, 0 means no scroll. Speed grows as the pointer nears the edge.
 */
export const edgeScrollSpeed = (
  pointerX: number,
  viewportLeft: number,
  viewportWidth: number,
  margin = EDGE_SCROLL_MARGIN_PX,
  maxSpeed = EDGE_SCROLL_MAX_PX,
): number => {
  const fromLeft = pointerX - viewportLeft;
  if (fromLeft < margin)
    return -maxSpeed * (1 - Math.max(0, fromLeft) / margin);
  const fromRight = viewportLeft + viewportWidth - pointerX;
  if (fromRight < margin)
    return maxSpeed * (1 - Math.max(0, fromRight) / margin);
  return 0;
};

/**
 * Time under the pointer during a scrub, kept inside the timeline so the cursor and the
 * scroll cannot run past the media end.
 */
export const scrubTimeMs = (
  offsetPx: number,
  pxPerSecond: number,
  durationMs: number,
): number => Math.min(durationMs, Math.max(0, pxToMs(offsetPx, pxPerSecond)));

/** Scroll position clamped to the track, so edge auto-scroll stops at the end. */
export const clampScrollLeft = (
  scrollLeft: number,
  scrollWidth: number,
  clientWidth: number,
): number =>
  Math.min(Math.max(0, scrollWidth - clientWidth), Math.max(0, scrollLeft));

/**
 * Reduces audio to one max-amplitude value (0..1) per window of `peaksPerSecond`.
 * Window edges are computed from the exact sample rate, so peak `i` always covers
 * the time `i / peaksPerSecond` even when the rate is not a multiple of `peaksPerSecond`.
 * Multiple channels are merged by taking the loudest sample.
 */
export const computePeaks = (
  channels: ArrayLike<number>[],
  sampleRate: number,
  peaksPerSecond: number,
): Float32Array => {
  const length = channels[0]?.length ?? 0;
  const samplesPerPeak = sampleRate / peaksPerSecond;
  const count = Math.ceil(length / samplesPerPeak);
  const peaks = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const from = Math.ceil(i * samplesPerPeak);
    const to = Math.min(length, Math.ceil((i + 1) * samplesPerPeak));
    let max = 0;
    for (const channel of channels) {
      for (let s = from; s < to; s++) {
        const v = Math.abs(channel[s]);
        if (v > max) max = v;
      }
    }
    peaks[i] = max;
  }
  return peaks;
};

export type PreviewEdge = "before" | "after" | "first" | "last";

/** Length of Aegisub's short previews around a line's edges. */
export const PREVIEW_MS = 500;

/**
 * The range played by Aegisub's audio-mode previews: 500 ms before the start, after the end, or
 * the first or last 500 ms of the line, clamped to the line and to 0.
 */
export const previewRange = (
  item: { start: number; end: number },
  edge: PreviewEdge,
  ms = PREVIEW_MS,
): { start: number; end: number } => {
  const { start, end } = item;
  switch (edge) {
    case "before":
      return { start: Math.max(0, start - ms), end: start };
    case "after":
      return { start: end, end: end + ms };
    case "first":
      return { start, end: Math.min(end, start + ms) };
    case "last":
      return { start: Math.max(start, end - ms), end };
  }
};

/**
 * Reads a time typed by the user: "SS", "MM:SS" or "H:MM:SS", each with optional fractional
 * seconds after "." or ",". Returns milliseconds, or null when the text is not a time.
 */
export const parseTimeInput = (text: string): number | null => {
  const match = /^(?:(?:(\d+):)?(\d+):)?(\d+)(?:[.,](\d{1,3}))?$/.exec(
    text.trim(),
  );
  if (!match) return null;
  const [, h = "0", m = "0", s, frac = ""] = match;
  return (
    (Number(h) * 3600 + Number(m) * 60 + Number(s)) * 1000 +
    Number(frac.padEnd(3, "0"))
  );
};
