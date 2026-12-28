import { useEffect, useRef, useState } from "react";
import type { SubtitleItem } from "@/modules/ass/utils/types";
import {
  clampZoom,
  DEFAULT_PX_PER_SECOND,
  fitZoom,
} from "@/modules/timeline/utils/timeline";

/** Timeline length when no media is loaded. */
const DEFAULT_TIMELINE_MS = 60_000;

type UseTimelineArgs = {
  events: SubtitleItem[];
  mediaUrl: string | null;
  mediaDurationMs: number;
};

/** Timeline length and zoom for the Timeline Waveform group. */
export const useTimeline = ({
  events,
  mediaUrl,
  mediaDurationMs,
}: UseTimelineArgs) => {
  const [pxPerSecond, setPxPerSecond] = useState(DEFAULT_PX_PER_SECOND);
  const [waveWidth, setWaveWidth] = useState(0);
  const waveWrapRef = useRef<HTMLDivElement>(null);

  const lastEnd = events.reduce((max, event) => Math.max(max, event.end), 0);
  const baseDuration =
    mediaUrl && mediaDurationMs > 0
      ? mediaDurationMs
      : Math.max(DEFAULT_TIMELINE_MS, lastEnd + 10_000);
  const timelineMs = Math.max(baseDuration, lastEnd);

  useEffect(() => {
    const el = waveWrapRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setWaveWidth(el.clientWidth));
    observer.observe(el);
    setWaveWidth(el.clientWidth);
    return () => observer.disconnect();
  }, []);

  // The zoom floor is the width that fits the whole timeline, so zooming out never shows empty space.
  const minZoom = fitZoom(waveWidth, timelineMs);
  const effectivePx = Math.max(pxPerSecond, minZoom);

  const zoomBy = (factor: number) => {
    setPxPerSecond((p) => clampZoom(Math.max(p, minZoom) * factor, minZoom));
  };

  return { waveWrapRef, timelineMs, effectivePx, zoomBy };
};

export type Timeline = ReturnType<typeof useTimeline>;
