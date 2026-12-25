import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import WaveSurfer from "wavesurfer.js";
import { getPlayheadMs, usePlayheadMs } from "../../state/playhead";
import type { SubtitleItem } from "../../utils/ass/types";
import {
  applyDrag,
  clampScrollLeft,
  edgeScrollSpeed,
  formatRulerLabel,
  msToPx,
  PEAKS_PER_SECOND,
  pxToMs,
  quantizeRange,
  snapRange,
  snapToFrame,
  rulerMinorStepMs,
  rulerStepMs,
  scrubTimeMs,
  type DragMode,
} from "../../utils/editor/timeline";
import { plainSubtitleText } from "../../utils/editor/subtitles";

const RULER_HEIGHT = 24;
const TRACK_HEIGHT = 150;
/** The wave sits under the ruler, so it gets the rest of the track. */
const WAVE_HEIGHT = TRACK_HEIGHT - RULER_HEIGHT;
const BLOCK_HEIGHT = 44;
const BLOCK_OVERSCAN_PX = 200;
/** A drag shorter than this on empty space counts as a click and seeks instead of drawing. */
const MIN_DRAW_MS = 100;

type WaveformProps = {
  /** False until media is opened; the timeline is hidden and a hint is shown instead. */
  hasMedia: boolean;
  peaks: Float32Array | null;
  durationMs: number;
  pxPerSecond: number;
  /** Video frame rate; drags and new subtitles snap to its frame boundaries. */
  frameRate: number;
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

/** Distance in screen pixels within which a dragged edge snaps to another subtitle edge or the playhead. */
const SNAP_PX = 8;

/** Edge times of every subtitle except the dragged one, plus the playhead. */
const snapTargets = (events: SubtitleItem[], exceptId: string): number[] => {
  const times = [getPlayheadMs()];
  for (const item of events)
    if (item.id !== exceptId) times.push(item.start, item.end);
  return times;
};

/**
 * Playhead line. It reads the playhead store itself, so playback ticks re-render only this line
 * and not the subtitle blocks.
 */
const Playhead = ({ pxPerSecond }: { pxPerSecond: number }) => {
  const currentMs = usePlayheadMs();
  return (
    <div
      className="playhead"
      style={{ left: msToPx(currentMs, pxPerSecond) }}
    />
  );
};

export const Waveform = ({
  hasMedia,
  peaks,
  durationMs,
  pxPerSecond,
  frameRate,
  events,
  selectedIds,
  draggableId,
  onSeek,
  onDraw,
  onSelect,
  onTimingChange,
  onZoomBy,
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
  const latest = useRef({
    events,
    pxPerSecond,
    durationMs,
    frameRate,
    onSeek,
    onDraw,
    onTimingChange,
    onZoomBy,
  });
  latest.current = {
    events,
    pxPerSecond,
    durationMs,
    frameRate,
    onSeek,
    onDraw,
    onTimingChange,
    onZoomBy,
  };

  const trackWidth = msToPx(durationMs, pxPerSecond);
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
    ws.load("", [peaks], peaks.length / PEAKS_PER_SECOND)
      .then(() => {
        if (cancelled) return;
        waveLoaded.current = true;
        ws.zoom(latest.current.pxPerSecond);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [peaks]);

  useEffect(() => {
    if (!waveLoaded.current) return;
    wavesurfer.current?.zoom(pxPerSecond);
  }, [pxPerSecond]);

  // Ctrl/Cmd + wheel zooms. It needs a non-passive listener so preventDefault stops page zoom.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      latest.current.onZoomBy(e.deltaY < 0 ? 1.2 : 1 / 1.2);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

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
        events: all,
        onTimingChange: change,
      } = latest.current;
      const scrolled =
        (scrollRef.current?.scrollLeft ?? startScrollLeft) - startScrollLeft;
      const delta = pxToMs(clientX - state.startX + scrolled, pps);
      const framed = quantizeRange(
        applyDrag(state, state.mode, delta, duration),
        state.mode,
        fps,
        duration,
      );
      // Snapping runs after framing so a snapped edge wins over the frame grid.
      const timing = state.bypassSnap
        ? framed
        : snapRange(
            framed,
            state.mode,
            snapTargets(all, state.id),
            pxToMs(SNAP_PX, pps),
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

  // Only blocks near the visible scroll window are mounted; the margin keeps edge handles from popping in.
  const visibleEvents = useMemo(() => {
    const from = scrollLeft - BLOCK_OVERSCAN_PX;
    const to = scrollLeft + viewportWidth + BLOCK_OVERSCAN_PX;
    return events.filter((item) => {
      const left = msToPx(item.start, pxPerSecond);
      const right =
        left + Math.max(6, msToPx(item.end - item.start, pxPerSecond));
      return right >= from && left <= to;
    });
  }, [events, pxPerSecond, scrollLeft, viewportWidth]);

  /** Ruler ticks for the visible range only, so long media does not create thousands of labels. */
  const rulerTicks = useMemo(() => {
    const stepMs = rulerStepMs(pxPerSecond);
    const fromMs = Math.max(
      0,
      pxToMs(scrollLeft - BLOCK_OVERSCAN_PX, pxPerSecond),
    );
    const toMs = Math.min(
      durationMs,
      pxToMs(scrollLeft + viewportWidth + BLOCK_OVERSCAN_PX, pxPerSecond),
    );
    const minorMs = rulerMinorStepMs(stepMs, pxPerSecond) ?? stepMs;
    const ticks: { ms: number; left: number; label: string | null }[] = [];
    for (
      let ms = Math.floor(fromMs / minorMs) * minorMs;
      ms <= toMs;
      ms += minorMs
    ) {
      const major = ms % stepMs === 0;
      ticks.push({
        ms,
        left: msToPx(ms, pxPerSecond),
        label: major ? formatRulerLabel(ms, stepMs) : null,
      });
    }
    return ticks;
  }, [durationMs, pxPerSecond, scrollLeft, viewportWidth]);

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

  /** Pointer down on the ruler scrubs; on the wave area it draws a new subtitle. */
  const handleTrackPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest(".waveform-ruler")) startScrub(e);
    else startDraw(e);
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
        const { durationMs: duration, frameRate: fps } = latest.current;
        latest.current.onDraw(
          Math.min(duration, snapToFrame(range.start, fps)),
          Math.min(duration, snapToFrame(range.end, fps)),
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
      <div
        ref={scrollRef}
        className="waveform"
        hidden={!hasMedia}
        onScroll={(e) => setScrollLeft(e.currentTarget.scrollLeft)}
      >
        <div
          ref={trackRef}
          className="waveform-track"
          style={{ width: trackWidth, height: trackHeight }}
          onPointerDown={handleTrackPointerDown}
        >
          <div
            ref={waveRef}
            className="waveform-wave"
            style={{
              top: RULER_HEIGHT,
              width: trackWidth,
              height: WAVE_HEIGHT,
            }}
          />
          <div
            className="waveform-center-line"
            aria-hidden="true"
            style={{ top: RULER_HEIGHT + WAVE_HEIGHT / 2 }}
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
            return (
              <div
                key={item.id}
                className={`subtitle-block${selected ? " selected" : ""}`}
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
                <span className="subtitle-block-label">
                  {plainSubtitleText(item.text) || "\u00a0"}
                </span>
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
      </div>
    </>
  );
};
