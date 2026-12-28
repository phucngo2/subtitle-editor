import { ScrollArea } from "@mantine/core";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { useAtomValue } from "jotai";
import WaveSurfer from "wavesurfer.js";
import {
  keyframesAtom,
  showKeyframesAtom,
  snapToKeyframesAtom,
} from "@/modules/media/state/keyframes";
import {
  getPlayheadMs,
  subscribePlayhead,
} from "@/modules/timeline/state/playhead";
import { autoScrollAtom } from "@/modules/timeline/state/timelineDisplay";
import {
  snapDistanceAtom,
  snapFramesAtom,
  snapLinesAtom,
  snapPlayheadAtom,
  showInactiveLinesAtom,
  waveformAppearanceAtom,
  wheelZoomAtom,
} from "@/modules/settings/state/preferences";
import {
  DEFAULT_RULER_DIVISIONS,
  type RulerDivisions,
} from "@/modules/timeline/config/timeline";
import type { SubtitleItem } from "@/modules/ass/utils/types";
import {
  applyDrag,
  clampScrollLeft,
  edgeScrollSpeed,
  formatRulerLabel,
  msToPx,
  PEAKS_PER_SECOND,
  pxToMs,
  frameTicksBetween,
  quantizeRange,
  snapRange,
  snapToFrame,
  rulerMinorStepMs,
  rulerStepMs,
  scrubTimeMs,
  type DragMode,
} from "@/modules/timeline/utils/timeline";
import {
  SPECTRUM_BANDS,
  SPECTRUM_COLUMNS_PER_SECOND,
  SPECTRUM_PALETTE,
} from "@/modules/timeline/utils/spectrum";
import { plainSubtitleText } from "@/modules/subtitles/utils/subtitles";
import { Playhead } from "./Playhead";

const RULER_HEIGHT = 24;
const TRACK_HEIGHT = 150;
/** The wave sits under the ruler, so it gets the rest of the track. */
const WAVE_HEIGHT = TRACK_HEIGHT - RULER_HEIGHT;
const BLOCK_HEIGHT = 44;
/** The band where subtitle blocks sit. Only presses inside it draw; presses above or below scrub the playhead. */
const SUBTITLE_LANE_TOP =
  RULER_HEIGHT + (TRACK_HEIGHT - RULER_HEIGHT - BLOCK_HEIGHT) / 2;
const SUBTITLE_LANE_BOTTOM = SUBTITLE_LANE_TOP + BLOCK_HEIGHT;
const BLOCK_OVERSCAN_PX = 200;
/** Auto-scroll pages the view once the playhead gets this close to the right edge. */
const AUTO_SCROLL_EDGE_PX = 24;
/** After paging, the playhead sits this far into the view, so the coming audio is visible. */
const AUTO_SCROLL_LEAD = 0.1;
/** Peak opacity of the spectrum color; the wave is drawn on top of it. */
const SPECTRUM_MAX_ALPHA = 0.85;
/** A drag shorter than this on empty space counts as a click and seeks instead of drawing. */
const MIN_DRAW_MS = 100;

/** Karaoke syllables of the draggable line, drawn inside its block with draggable boundaries. */
export type WaveformKaraoke = {
  /** Absolute times in milliseconds. */
  syllables: { start: number; end: number; text: string }[];
  /** Moves the boundary after syllable `index` to `ms`; `gestureKey` groups one drag into one undo step. */
  onBoundaryChange: (index: number, ms: number, gestureKey: string) => void;
  onPlaySyllable: (index: number) => void;
};

type WaveformProps = {
  /** False until media is opened; the timeline is hidden and a hint is shown instead. */
  hasMedia: boolean;
  peaks: Float32Array | null;
  peaksPerSecond?: number;
  /** Frequency-by-time grid drawn behind the wave; null until audio is decoded. */
  spectrum: Uint8Array | null;
  spectrumColumnsPerSecond?: number;
  /** Hides the wave without unloading it, so it returns instantly when turned back on. */
  showWaveform: boolean;
  /** Hides the spectrum canvas. */
  showSpectrum: boolean;
  durationMs: number;
  pxPerSecond: number;
  /** Tick intervals between two ruler labels. */
  rulerDivisions?: RulerDivisions;
  /** Video frame rate; drags and new subtitles snap to its frame boundaries. */
  frameRate: number;
  /** Real frame times in ms for VFR video; when empty, the constant `frameRate` grid is used. */
  frameTimes?: readonly number[];
  events: SubtitleItem[];
  selectedIds: Set<string>;
  /** The only item that can be moved or resized. It is null when zero or several items are selected. */
  draggableId: string | null;
  onSeek: (ms: number) => void;
  /** Called when a drag on empty space ends; the range is in milliseconds. */
  onDraw: (start: number, end: number) => void;
  onSelect: (id: string, additive: boolean) => void;
  /** `gestureKey` groups every move of one drag into a single undo step. */
  onTimingChange: (
    id: string,
    start: number,
    end: number,
    gestureKey: string,
  ) => void;
  onZoomBy: (factor: number) => void;
  karaoke?: WaveformKaraoke | null;
};

type DragState = {
  id: string;
  mode: DragMode;
  startX: number;
  start: number;
  end: number;
  gestureKey: string;
  /** Holding Alt during the drag turns snapping off. */
  bypassSnap: boolean;
};

/** Edge times of every subtitle except the dragged one, plus the playhead. */
const NO_KEYFRAMES: number[] = [];
const NO_FRAME_TIMES: number[] = [];

const snapTargets = (
  events: SubtitleItem[],
  exceptId: string,
  keyframes: number[],
  lines: boolean,
  playhead: boolean,
): number[] => {
  const times = [...keyframes];
  if (playhead) times.push(getPlayheadMs());
  if (lines) {
    for (const item of events)
      if (item.id !== exceptId) times.push(item.start, item.end);
  }
  return times;
};

export const Waveform = ({
  hasMedia,
  peaks,
  peaksPerSecond = PEAKS_PER_SECOND,
  spectrum,
  spectrumColumnsPerSecond = SPECTRUM_COLUMNS_PER_SECOND,
  showWaveform,
  showSpectrum,
  durationMs,
  pxPerSecond,
  rulerDivisions = DEFAULT_RULER_DIVISIONS,
  frameRate,
  frameTimes = NO_FRAME_TIMES,
  events,
  selectedIds,
  draggableId,
  onSeek,
  onDraw,
  onSelect,
  onTimingChange,
  onZoomBy,
  karaoke = null,
}: WaveformProps) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const waveRef = useRef<HTMLDivElement>(null);
  const wavesurfer = useRef<WaveSurfer | null>(null);
  const [scrollLeft, setScrollLeft] = useState(0);
  const [viewportWidth, setViewportWidth] = useState(0);
  // Which edge stays put when a block is narrower than its minimum visible width (see the block render).
  const [anchors, setAnchors] = useState<Record<string, "start" | "end">>({});
  const [draft, setDraft] = useState<{ start: number; end: number } | null>(
    null,
  );
  const drag = useRef<DragState | null>(null);
  const gestureCount = useRef(0);

  // Keep the latest props in refs so window-level drag listeners never read stale values.
  const keyframes = useAtomValue(keyframesAtom);
  const showKeyframes = useAtomValue(showKeyframesAtom);
  const snapToKeyframes = useAtomValue(snapToKeyframesAtom);
  const snapDistance = useAtomValue(snapDistanceAtom);
  const snapFrames = useAtomValue(snapFramesAtom);
  const snapLines = useAtomValue(snapLinesAtom);
  const snapPlayhead = useAtomValue(snapPlayheadAtom);
  const wheelZoom = useAtomValue(wheelZoomAtom);
  const showInactiveLines = useAtomValue(showInactiveLinesAtom);
  const waveformAppearance = useAtomValue(waveformAppearanceAtom);
  const snapKeyframes = snapToKeyframes ? keyframes : NO_KEYFRAMES;

  const latest = useRef({
    events,
    pxPerSecond,
    durationMs,
    frameRate,
    frameTimes,
    snapKeyframes,
    snapDistance,
    snapFrames,
    snapLines,
    snapPlayhead,
    onSeek,
    onDraw,
    onTimingChange,
    onZoomBy,
    karaoke,
  });
  latest.current = {
    events,
    pxPerSecond,
    durationMs,
    frameRate,
    frameTimes,
    snapKeyframes,
    snapDistance,
    snapFrames,
    snapLines,
    snapPlayhead,
    onSeek,
    onDraw,
    onTimingChange,
    onZoomBy,
    karaoke,
  };

  // Pages the view when the playhead leaves it, so playback and seeks elsewhere stay visible.
  const autoScroll = useAtomValue(autoScrollAtom);
  useEffect(() => {
    if (!autoScroll) return;
    return subscribePlayhead(() => {
      const el = scrollRef.current;
      if (!el || drag.current) return;
      const x = msToPx(getPlayheadMs(), latest.current.pxPerSecond);
      const visible =
        x >= el.scrollLeft &&
        x <= el.scrollLeft + el.clientWidth - AUTO_SCROLL_EDGE_PX;
      if (!visible)
        el.scrollLeft = Math.max(0, x - el.clientWidth * AUTO_SCROLL_LEAD);
    });
  }, [autoScroll]);

  // The ruler always spans the viewport, even when the media is shorter than the visible area.
  const trackWidth = Math.max(msToPx(durationMs, pxPerSecond), viewportWidth);
  const trackHeight = TRACK_HEIGHT;

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setViewportWidth(el.clientWidth));
    observer.observe(el);
    setViewportWidth(el.clientWidth);
    return () => observer.disconnect();
  }, []);

  // Wavesurfer draws the waveform. The instance is created once; peaks are fed in with load(), which needs no URL.
  useEffect(() => {
    const container = waveRef.current;
    if (!container) return;
    const ws = WaveSurfer.create({
      container,
      height: WAVE_HEIGHT,
      // Muted neutral tone so the wave reads as background in both light and dark themes.
      waveColor: "rgba(134, 142, 150, 0.5)",
      progressColor: "rgba(134, 142, 150, 0.5)",
      cursorWidth: 0,
      interact: false,
      hideScrollbar: true,
      normalize: true,
      minPxPerSec: latest.current.pxPerSecond,
    });
    wavesurfer.current = ws;
    return () => {
      ws.destroy();
      wavesurfer.current = null;
    };
  }, []);

  // Precomputed peaks go in as one mono channel. Wavesurfer mirrors a mono channel around the centre line.
  // Zoom is only valid once the load has finished, so waveLoaded gates it.
  const waveLoaded = useRef(false);
  useEffect(() => {
    const ws = wavesurfer.current;
    if (!ws) return;
    waveLoaded.current = false;
    if (!peaks) {
      ws.empty();
      return;
    }
    let cancelled = false;
    ws.load("", [peaks], peaks.length / peaksPerSecond)
      .then(() => {
        if (cancelled) return;
        waveLoaded.current = true;
        ws.zoom(latest.current.pxPerSecond);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [peaks, peaksPerSecond]);

  useEffect(() => {
    if (!waveLoaded.current) return;
    wavesurfer.current?.zoom(pxPerSecond);
  }, [pxPerSecond]);

  useEffect(() => {
    const color =
      waveformAppearance === "accent"
        ? "rgba(34, 139, 230, 0.6)"
        : "rgba(134, 142, 150, 0.5)";
    wavesurfer.current?.setOptions({ waveColor: color, progressColor: color });
  }, [waveformAppearance]);

  // The spectrum is only painted for the visible part of the track, so long media at high zoom
  // never needs a canvas wider than the viewport.
  const spectrumLeft = Math.max(0, Math.floor(scrollLeft));
  const spectrumWidth = Math.max(
    0,
    Math.min(viewportWidth, trackWidth - spectrumLeft),
  );
  const spectrumRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = spectrumRef.current;
    if (!canvas || !spectrum || spectrumWidth <= 0) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    canvas.width = spectrumWidth;
    canvas.height = WAVE_HEIGHT;
    const image = ctx.createImageData(spectrumWidth, WAVE_HEIGHT);
    const data = image.data;
    const columns = spectrum.length / SPECTRUM_BANDS;
    for (let x = 0; x < spectrumWidth; x++) {
      const col = Math.floor(
        ((spectrumLeft + x) / pxPerSecond) * spectrumColumnsPerSecond,
      );
      if (col < 0 || col >= columns) continue;
      for (let y = 0; y < WAVE_HEIGHT; y++) {
        // Low frequencies sit at the bottom of the track.
        const band =
          SPECTRUM_BANDS - 1 - Math.floor((y * SPECTRUM_BANDS) / WAVE_HEIGHT);
        const value = spectrum[col * SPECTRUM_BANDS + band];
        const i = (y * spectrumWidth + x) * 4;
        data[i] = SPECTRUM_PALETTE[value * 3];
        data[i + 1] = SPECTRUM_PALETTE[value * 3 + 1];
        data[i + 2] = SPECTRUM_PALETTE[value * 3 + 2];
        data[i + 3] = Math.round((value / 255) * SPECTRUM_MAX_ALPHA * 255);
      }
    }
    ctx.putImageData(image, 0, 0);
  }, [
    spectrum,
    pxPerSecond,
    spectrumLeft,
    spectrumWidth,
    spectrumColumnsPerSecond,
  ]);

  // A non-passive listener is needed to prevent page zoom or scrolling when zooming the timeline.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (wheelZoom === "wheel" && e.shiftKey) {
        const delta = e.deltaX || e.deltaY;
        if (delta === 0) return;
        const scale =
          e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientWidth : 1;
        e.preventDefault();
        el.scrollLeft = clampScrollLeft(
          el.scrollLeft + delta * scale,
          el.scrollWidth,
          el.clientWidth,
        );
        return;
      }
      if (
        wheelZoom === "off" ||
        (wheelZoom === "modifier" && !e.ctrlKey && !e.metaKey) ||
        e.deltaY === 0
      )
        return;
      e.preventDefault();
      latest.current.onZoomBy(e.deltaY < 0 ? 1.2 : 1 / 1.2);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [wheelZoom]);

  /**
   * Re-runs `apply` every frame while the pointer is held. Near either edge of the scroll
   * viewport it also scrolls, so the timeline keeps moving even when the pointer is still.
   */
  const followPointer = (
    startClientX: number,
    apply: (clientX: number) => void,
  ) => {
    let pointerX = startClientX;
    let frame = 0;
    let active = true;
    const tick = () => {
      if (!active) return;
      const el = scrollRef.current;
      if (el) {
        const rect = el.getBoundingClientRect();
        const speed = edgeScrollSpeed(pointerX, rect.left, rect.width);
        if (speed !== 0) {
          el.scrollLeft = clampScrollLeft(
            el.scrollLeft + speed,
            el.scrollWidth,
            el.clientWidth,
          );
        }
      }
      apply(pointerX);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return {
      move: (clientX: number) => {
        pointerX = clientX;
        apply(clientX);
      },
      stop: () => {
        active = false;
        cancelAnimationFrame(frame);
      },
    };
  };

  const beginDrag = (
    e: ReactPointerEvent,
    item: SubtitleItem,
    mode: DragMode,
  ) => {
    e.stopPropagation();
    e.preventDefault();
    const additive = e.ctrlKey || e.metaKey || e.shiftKey;
    if (additive) {
      onSelect(item.id, true);
      return;
    }
    // A plain press makes the block the active one and drags it straight away.
    if (item.id !== draggableId) onSelect(item.id, false);
    // Dragging a start edge keeps the end fixed; any other drag keeps the start fixed.
    setAnchors((prev) => ({
      ...prev,
      [item.id]: mode === "start" ? "end" : "start",
    }));
    gestureCount.current += 1;
    const startScrollLeft = scrollRef.current?.scrollLeft ?? 0;
    drag.current = {
      id: item.id,
      mode,
      startX: e.clientX,
      start: item.start,
      end: item.end,
      gestureKey: `timing:${gestureCount.current}`,
      bypassSnap: e.altKey,
    };

    // Scrolling moves the content under the pointer, so the delta includes the scroll change.
    const apply = (clientX: number) => {
      const state = drag.current;
      if (!state) return;
      const {
        pxPerSecond: pps,
        durationMs: duration,
        frameRate: fps,
        frameTimes: times,
        events: all,
        snapKeyframes: keyframeTimes,
        snapDistance: distance,
        snapFrames: frames,
        snapLines: lines,
        snapPlayhead: playhead,
        onTimingChange: change,
      } = latest.current;
      const scrolled =
        (scrollRef.current?.scrollLeft ?? startScrollLeft) - startScrollLeft;
      const delta = pxToMs(clientX - state.startX + scrolled, pps);
      const dragged = applyDrag(state, state.mode, delta, duration);
      const framed = frames
        ? quantizeRange(dragged, state.mode, fps, duration, times)
        : dragged;
      // Snapping runs after framing so a snapped edge wins over the frame grid.
      const timing = state.bypassSnap
        ? framed
        : snapRange(
            framed,
            state.mode,
            snapTargets(all, state.id, keyframeTimes, lines, playhead),
            pxToMs(distance, pps),
          );
      change(state.id, timing.start, timing.end, state.gestureKey);
    };
    const follower = followPointer(e.clientX, apply);
    const onMove = (event: PointerEvent) => {
      if (drag.current) drag.current.bypassSnap = event.altKey;
      follower.move(event.clientX);
    };
    const onUp = () => {
      follower.stop();
      drag.current = null;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  /** Drags the boundary after karaoke syllable `index`; the line's own edges stay put. */
  const beginBoundaryDrag = (e: ReactPointerEvent, index: number) => {
    const track = trackRef.current;
    if (!track) return;
    e.stopPropagation();
    e.preventDefault();
    gestureCount.current += 1;
    const gestureKey = `karaoke:${gestureCount.current}`;
    const follower = followPointer(e.clientX, (clientX) => {
      const ms = scrubTimeMs(
        clientX - track.getBoundingClientRect().left,
        latest.current.pxPerSecond,
        latest.current.durationMs,
      );
      latest.current.karaoke?.onBoundaryChange(index, ms, gestureKey);
    });
    const onMove = (event: PointerEvent) => follower.move(event.clientX);
    const onUp = () => {
      follower.stop();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  // Only blocks near the visible scroll window are mounted; the margin keeps edge handles from popping in.
  const visibleEvents = useMemo(() => {
    const from = scrollLeft - BLOCK_OVERSCAN_PX;
    const to = scrollLeft + viewportWidth + BLOCK_OVERSCAN_PX;
    return events.filter((item) => {
      if (
        !showInactiveLines &&
        !selectedIds.has(item.id) &&
        item.id !== draggableId
      )
        return false;
      const left = msToPx(item.start, pxPerSecond);
      const right =
        left + Math.max(6, msToPx(item.end - item.start, pxPerSecond));
      return right >= from && left <= to;
    });
  }, [
    events,
    pxPerSecond,
    scrollLeft,
    viewportWidth,
    showInactiveLines,
    selectedIds,
    draggableId,
  ]);

  /** Keyframe markers inside the visible range. Keyframes are thin, so they are drawn without labels. */
  const visibleKeyframes = useMemo(() => {
    if (!showKeyframes) return [];
    const fromMs = pxToMs(scrollLeft - BLOCK_OVERSCAN_PX, pxPerSecond);
    const toMs = pxToMs(
      scrollLeft + viewportWidth + BLOCK_OVERSCAN_PX,
      pxPerSecond,
    );
    return keyframes.filter((ms) => ms >= fromMs && ms <= toMs);
  }, [keyframes, showKeyframes, pxPerSecond, scrollLeft, viewportWidth]);

  /** Ruler ticks for the visible range only, so long media does not create thousands of labels. */
  const rulerTicks = useMemo(() => {
    const stepMs = rulerStepMs(pxPerSecond);
    const fromMs = Math.max(
      0,
      pxToMs(scrollLeft - BLOCK_OVERSCAN_PX, pxPerSecond),
    );
    const toMs = pxToMs(
      scrollLeft + viewportWidth + BLOCK_OVERSCAN_PX,
      pxPerSecond,
    );
    const minorMs =
      rulerMinorStepMs(stepMs, pxPerSecond, rulerDivisions) ?? stepMs;
    const ticks: { ms: number; left: number; label: string | null }[] = [];
    // With real frame times, the minor ticks become one per frame when frames are wide enough to show.
    const frameMs = frameTicksBetween(frameTimes, fromMs, toMs, pxPerSecond);
    const majorMs = new Set<number>();
    for (
      let ms = Math.floor(fromMs / minorMs) * minorMs;
      ms <= toMs;
      ms += minorMs
    ) {
      const major = ms % stepMs === 0;
      if (major || frameMs.length === 0) {
        if (major) majorMs.add(ms);
        ticks.push({
          ms,
          left: msToPx(ms, pxPerSecond),
          label: major ? formatRulerLabel(ms, stepMs) : null,
        });
      }
    }
    for (const ms of frameMs) {
      if (majorMs.has(ms)) continue;
      ticks.push({ ms, left: msToPx(ms, pxPerSecond), label: null });
    }
    return ticks.sort((a, b) => a.ms - b.ms);
  }, [frameTimes, pxPerSecond, rulerDivisions, scrollLeft, viewportWidth]);

  const startScrub = (e: ReactPointerEvent<HTMLDivElement>) => {
    const track = trackRef.current;
    if (!track) return;
    e.preventDefault();
    const toMs = (clientX: number) =>
      scrubTimeMs(
        clientX - track.getBoundingClientRect().left,
        latest.current.pxPerSecond,
        latest.current.durationMs,
      );
    latest.current.onSeek(toMs(e.clientX));
    const follower = followPointer(e.clientX, (clientX) =>
      latest.current.onSeek(toMs(clientX)),
    );
    const onMove = (event: PointerEvent) => follower.move(event.clientX);
    const onUp = () => {
      follower.stop();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  /** Pointer down inside the subtitle lane draws a new subtitle; anywhere else on the track scrubs the playhead. */
  const handleTrackPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const top = trackRef.current?.getBoundingClientRect().top ?? 0;
    const y = e.clientY - top;
    if (y >= SUBTITLE_LANE_TOP && y < SUBTITLE_LANE_BOTTOM) startDraw(e);
    else startScrub(e);
  };

  /**
   * Drags out a new subtitle block. A press without real movement seeks instead,
   * so a plain click still moves the playhead.
   */
  const startDraw = (e: ReactPointerEvent<HTMLDivElement>) => {
    const track = trackRef.current;
    if (!track) return;
    e.preventDefault();
    const toMs = (clientX: number) =>
      scrubTimeMs(
        clientX - track.getBoundingClientRect().left,
        latest.current.pxPerSecond,
        latest.current.durationMs,
      );
    const anchor = toMs(e.clientX);
    let range = { start: anchor, end: anchor };
    const follower = followPointer(e.clientX, (clientX) => {
      const ms = toMs(clientX);
      range = { start: Math.min(anchor, ms), end: Math.max(anchor, ms) };
      setDraft(range);
    });
    const onMove = (event: PointerEvent) => follower.move(event.clientX);
    const onUp = () => {
      follower.stop();
      setDraft(null);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      if (range.end - range.start >= MIN_DRAW_MS) {
        const {
          durationMs: duration,
          frameRate: fps,
          frameTimes: times,
          snapFrames: frames,
        } = latest.current;
        latest.current.onDraw(
          Math.min(
            duration,
            frames ? snapToFrame(range.start, fps, times) : range.start,
          ),
          Math.min(
            duration,
            frames ? snapToFrame(range.end, fps, times) : range.end,
          ),
        );
      } else {
        latest.current.onSeek(anchor);
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  return (
    <>
      {!hasMedia && (
        <div className="waveform-empty">Open media to see its waveform.</div>
      )}
      <ScrollArea.Autosize
        viewportRef={scrollRef}
        onScrollPositionChange={({ x }) => setScrollLeft(x)}
        mah={300}
        type="auto"
        scrollbars="xy"
        className="waveform"
        hidden={!hasMedia}
      >
        <div
          ref={trackRef}
          className="waveform-track"
          role="region"
          aria-label="Subtitle timeline"
          tabIndex={0}
          title="Click the timeline, then use Left and Right to step frames (default shortcuts)."
          style={{ width: trackWidth, height: trackHeight }}
          onPointerDownCapture={(event) => {
            if (event.button === 0)
              trackRef.current?.focus({ preventScroll: true });
          }}
          onPointerDown={handleTrackPointerDown}
        >
          {spectrum && showSpectrum && (
            <canvas
              ref={spectrumRef}
              className="waveform-spectrum"
              aria-hidden="true"
              style={{
                top: RULER_HEIGHT,
                left: spectrumLeft,
                width: spectrumWidth,
                height: WAVE_HEIGHT,
              }}
            />
          )}
          <div
            ref={waveRef}
            className="waveform-wave"
            style={{
              top: RULER_HEIGHT,
              width: trackWidth,
              height: WAVE_HEIGHT,
              display: showWaveform ? undefined : "none",
            }}
          />
          <div
            className="waveform-center-line"
            aria-hidden="true"
            style={{
              top: RULER_HEIGHT + WAVE_HEIGHT / 2,
              display: showWaveform ? undefined : "none",
            }}
          />
          <div
            className="waveform-ruler"
            style={{ width: trackWidth, height: RULER_HEIGHT }}
          >
            {rulerTicks.map((tick) => (
              <span
                key={tick.ms}
                className={
                  tick.label === null
                    ? "waveform-ruler-tick minor"
                    : "waveform-ruler-tick"
                }
                style={{ left: tick.left }}
              >
                {tick.label}
              </span>
            ))}
          </div>
          {visibleKeyframes.map((ms) => (
            <div
              key={ms}
              className="waveform-keyframe"
              aria-hidden="true"
              style={{ left: msToPx(ms, pxPerSecond) }}
            />
          ))}
          {visibleEvents.map((item) => {
            // A block narrower than its minimum visible width is drawn from the edge that is not being dragged,
            // so dragging one edge never moves the other.
            const width = Math.max(
              6,
              msToPx(item.end - item.start, pxPerSecond),
            );
            const left =
              anchors[item.id] === "end"
                ? msToPx(item.end, pxPerSecond) - width
                : msToPx(item.start, pxPerSecond);
            const selected = selectedIds.has(item.id);
            const draggable = item.id === draggableId;
            const syllables = draggable ? karaoke?.syllables : undefined;
            return (
              <div
                key={item.id}
                className={`subtitle-block${selected ? " selected" : ""}${syllables ? " karaoke" : ""}`}
                title={plainSubtitleText(item.text)}
                style={{
                  left,
                  width,
                  top:
                    RULER_HEIGHT +
                    (TRACK_HEIGHT - RULER_HEIGHT - BLOCK_HEIGHT) / 2,
                  height: BLOCK_HEIGHT,
                  zIndex: selected ? 2 : 1,
                }}
                onPointerDown={(e) => beginDrag(e, item, "move")}
              >
                {draggable && (
                  <div
                    className="subtitle-handle start"
                    onPointerDown={(e) => beginDrag(e, item, "start")}
                  />
                )}
                {syllables ? (
                  <>
                    {syllables.map((syl, index) => (
                      <span
                        key={index}
                        className="karaoke-syllable"
                        title={`Play "${syl.text.trim()}"`}
                        style={{
                          left: msToPx(syl.start, pxPerSecond) - left,
                          width: msToPx(syl.end - syl.start, pxPerSecond),
                        }}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          karaoke?.onPlaySyllable(index);
                        }}
                      >
                        {syl.text}
                      </span>
                    ))}
                    {syllables.slice(0, -1).map((syl, index) => (
                      <div
                        key={`b${index}`}
                        className="karaoke-boundary"
                        role="separator"
                        aria-label={`Boundary after syllable ${index + 1}`}
                        style={{ left: msToPx(syl.end, pxPerSecond) - left }}
                        onPointerDown={(e) => beginBoundaryDrag(e, index)}
                      />
                    ))}
                  </>
                ) : (
                  <span className="subtitle-block-label">
                    {plainSubtitleText(item.text) || "\u00a0"}
                  </span>
                )}
                {draggable && (
                  <div
                    className="subtitle-handle end"
                    onPointerDown={(e) => beginDrag(e, item, "end")}
                  />
                )}
              </div>
            );
          })}
          {draft && (
            <div
              className="subtitle-draft"
              style={{
                left: msToPx(draft.start, pxPerSecond),
                width: msToPx(draft.end - draft.start, pxPerSecond),
                top:
                  RULER_HEIGHT +
                  (TRACK_HEIGHT - RULER_HEIGHT - BLOCK_HEIGHT) / 2,
                height: BLOCK_HEIGHT,
              }}
            />
          )}
          <Playhead pxPerSecond={pxPerSecond} />
        </div>
      </ScrollArea.Autosize>
    </>
  );
};
