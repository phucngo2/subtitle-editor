import type { SubtitleItem } from "@/modules/ass/utils/types";

/**
 * Closes small gaps between consecutive selected subtitles so they touch. `bias` sets where the shared
 * boundary lands inside the gap: 1 extends the earlier subtitle, 0 pulls the later one back, 0.5 splits it.
 * Pairs where either subtitle is outside `ids` are left alone, so unselected lines never move.
 */
export const makeAdjacentContinuous = (
  events: SubtitleItem[],
  ids: Set<string>,
  thresholdMs: number,
  bias: number,
): SubtitleItem[] => {
  const order = [...events].sort((a, b) => a.start - b.start);
  const updated = new Map<string, SubtitleItem>();
  const current = (event: SubtitleItem) => updated.get(event.id) ?? event;

  for (let i = 0; i < order.length - 1; i += 1) {
    const a = current(order[i]);
    const b = current(order[i + 1]);
    if (!ids.has(a.id) || !ids.has(b.id)) continue;
    const gap = b.start - a.end;
    if (gap <= 0 || gap > thresholdMs) continue;
    const boundary = a.end + Math.round(gap * bias);
    updated.set(a.id, { ...a, end: boundary });
    updated.set(b.id, { ...b, start: boundary });
  }

  return events.map((event) => updated.get(event.id) ?? event);
};
