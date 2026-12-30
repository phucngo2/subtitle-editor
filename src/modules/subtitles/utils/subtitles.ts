import {
  createSubtitleItem,
  parseAss,
  serializeAss,
} from "@/modules/ass/utils/ass";
import type {
  AssScript,
  AssStyle,
  SubtitleItem,
} from "@/modules/ass/utils/types";
import {
  MIN_SUBTITLE_MS,
  stepFrame,
  stepFrameInTimes,
} from "@/modules/timeline/utils/timeline";

export const updateEvent = (
  events: SubtitleItem[],
  id: string,
  patch: Partial<SubtitleItem>,
): SubtitleItem[] => {
  return events.map((event) =>
    event.id === id ? { ...event, ...patch } : event,
  );
};

export const setSubtitleStyle = (
  events: SubtitleItem[],
  ids: Set<string>,
  style: string,
): SubtitleItem[] =>
  events.map((event) => (ids.has(event.id) ? { ...event, style } : event));

/** Applies the same field changes to every subtitle in `ids`. */
export const patchEvents = (
  events: SubtitleItem[],
  ids: Set<string>,
  patch: Partial<Omit<SubtitleItem, "id">>,
): SubtitleItem[] =>
  events.map((event) => (ids.has(event.id) ? { ...event, ...patch } : event));

/**
 * Ids of unselected subtitles whose time range overlaps any selected subtitle.
 * Selected time ranges are merged first, so each lookup is a binary search.
 */
export const overlappingSubtitleIds = (
  events: SubtitleItem[],
  selectedIds: Set<string>,
): Set<string> => {
  const spans = events
    .filter((event) => selectedIds.has(event.id))
    .map((event) => [event.start, event.end] as const)
    .sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const [start, end] of spans) {
    const last = merged[merged.length - 1];
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }

  const overlaps = (event: SubtitleItem) => {
    // First merged span that ends after this subtitle starts.
    let low = 0;
    let high = merged.length;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (merged[mid][1] > event.start) high = mid;
      else low = mid + 1;
    }
    return low < merged.length && merged[low][0] < event.end;
  };

  const ids = new Set<string>();
  if (merged.length === 0) return ids;
  for (const event of events)
    if (!selectedIds.has(event.id) && overlaps(event)) ids.add(event.id);
  return ids;
};

/** Keeps the range endpoint last so it remains the active subtitle. */
export const selectSubtitleRange = (
  events: SubtitleItem[],
  anchorId: string,
  targetId: string,
  existingIds: string[] = [],
): string[] => {
  const target = events.findIndex((event) => event.id === targetId);
  if (target === -1)
    throw new Error("The subtitle selection target no longer exists.");
  const foundAnchor = events.findIndex((event) => event.id === anchorId);
  const anchor = foundAnchor === -1 ? target : foundAnchor;
  const range = events
    .slice(Math.min(anchor, target), Math.max(anchor, target) + 1)
    .map((event) => event.id);
  if (target < anchor) range.reverse();
  const rangeIds = new Set(range);
  return [...existingIds.filter((id) => !rangeIds.has(id)), ...range];
};

export const removeEvents = (
  events: SubtitleItem[],
  ids: Set<string>,
): SubtitleItem[] => {
  return events.filter((event) => !ids.has(event.id));
};

/** Moves the item at `from` so it ends up at index `to`. */
export const moveItem = <T>(list: T[], from: number, to: number): T[] => {
  if (from < 0 || from >= list.length) return list;
  const target = Math.min(Math.max(to, 0), list.length - 1);
  if (from === target) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(target, 0, item);
  return next;
};

/** Inserts items after `afterId`, or at the end when it is null or not found. */
export const insertAfter = (
  events: SubtitleItem[],
  afterId: string | null,
  items: SubtitleItem[],
): SubtitleItem[] => {
  const index =
    afterId === null ? -1 : events.findIndex((event) => event.id === afterId);
  if (index === -1) return [...events, ...items];
  return [...events.slice(0, index + 1), ...items, ...events.slice(index + 1)];
};

/** Inserts items before `beforeId`, or at the start when it is not found. */
export const insertBefore = (
  events: SubtitleItem[],
  beforeId: string,
  items: SubtitleItem[],
): SubtitleItem[] => {
  const index = events.findIndex((event) => event.id === beforeId);
  if (index === -1) return [...items, ...events];
  return [...events.slice(0, index), ...items, ...events.slice(index)];
};

/** Inserts an item before the first subtitle that starts later, keeping the list in start-time order. */
export const insertByStart = (
  events: SubtitleItem[],
  item: SubtitleItem,
): SubtitleItem[] => {
  const index = events.findIndex((event) => event.start > item.start);
  if (index === -1) return [...events, item];
  return [...events.slice(0, index), item, ...events.slice(index)];
};

/** Actor, effect and layer a new subtitle can copy from the subtitle it is inserted next to. */
export type NewSubtitleFields = Partial<
  Pick<SubtitleItem, "name" | "effect" | "layer">
>;

export type NewSubtitleOptions = {
  style: boolean;
  actor: boolean;
  effect: boolean;
  /** Fixed values from settings. Null follows the source subtitle. */
  fixedStyle?: string | null;
  fixedActor?: string | null;
  fixedLayer?: number | null;
};

/**
 * The style, actor, effect and layer for a new subtitle. `source` is the subtitle the user is working from, or null.
 * A fixed value wins over the source. Otherwise the style and actor are copied only when their setting is on,
 * and the layer always follows the source. Without a source the style falls back to `fallbackStyle`.
 */
export const inheritedFields = (
  source: SubtitleItem | null,
  fallbackStyle: string,
  options: NewSubtitleOptions,
): { style: string } & NewSubtitleFields => ({
  style:
    options.fixedStyle ??
    (options.style && source ? source.style : fallbackStyle),
  name: options.fixedActor ?? (options.actor && source ? source.name : ""),
  effect: options.effect && source ? source.effect : "",
  layer: options.fixedLayer ?? source?.layer ?? 0,
});

/**
 * Creates a subtitle to follow the one with `afterId`: it starts where that subtitle ends and ends where the
 * next subtitle starts, or `fallbackDurationMs` later when it is the last one. Returns null if `afterId` is unknown.
 */
export const createFollowingSubtitle = (
  events: SubtitleItem[],
  afterId: string,
  style: string,
  fallbackDurationMs: number,
  fields: NewSubtitleFields = {},
): SubtitleItem | null => {
  const index = events.findIndex((event) => event.id === afterId);
  if (index === -1) return null;
  const start = events[index].end;
  const next = events[index + 1];
  const end = next ? next.start : start + fallbackDurationMs;
  return createSubtitleItem({ start, end, style, ...fields });
};

/**
 * Moves the start and/or end of the given subtitles (all when `ids` is null) by `offsetMs`.
 * Times never go below zero, and a moved start is kept at or before its end.
 */
export const shiftSubtitles = (
  events: SubtitleItem[],
  ids: Set<string> | null,
  offsetMs: number,
  fields: { start: boolean; end: boolean },
): SubtitleItem[] =>
  events.map((event) => {
    if (ids && !ids.has(event.id)) return event;
    let start = fields.start
      ? Math.max(0, event.start + offsetMs)
      : event.start;
    let end = fields.end ? Math.max(0, event.end + offsetMs) : event.end;
    if (start > end) {
      if (fields.start && !fields.end) start = end;
      else end = start;
    }
    return start === event.start && end === event.end
      ? event
      : { ...event, start, end };
  });

/**
 * Creates a subtitle to precede the one with `beforeId`: it ends where that subtitle starts and begins where the
 * previous subtitle ends, or `fallbackDurationMs` earlier when it is the first one. Returns null if `beforeId` is unknown.
 */
export const createPrecedingSubtitle = (
  events: SubtitleItem[],
  beforeId: string,
  style: string,
  fallbackDurationMs: number,
  fields: NewSubtitleFields = {},
): SubtitleItem | null => {
  const index = events.findIndex((event) => event.id === beforeId);
  if (index === -1) return null;
  const end = events[index].start;
  const previous = events[index - 1];
  const start = previous
    ? Math.min(previous.end, end)
    : Math.max(0, end - fallbackDurationMs);
  return createSubtitleItem({ start, end, style, ...fields });
};

/**
 * Splits a subtitle at `atMs`. Both halves keep the text. Returns null when the split point is too close
 * to either edge, so neither half would be shorter than the minimum length.
 */
export const splitSubtitle = (
  events: SubtitleItem[],
  id: string,
  atMs: number,
  minLengthMs: number,
): { events: SubtitleItem[]; ids: [string, string] } | null => {
  const item = events.find((event) => event.id === id);
  if (!item) return null;
  if (atMs - item.start < minLengthMs || item.end - atMs < minLengthMs)
    return null;
  const second = createSubtitleItem({
    ...item,
    id: crypto.randomUUID(),
    start: atMs,
    end: item.end,
  });
  const next = events.flatMap((event) =>
    event.id === id ? [{ ...event, end: atMs }, second] : [event],
  );
  return { events: next, ids: [id, second.id] };
};

/**
 * Joins the given subtitles into one. The result spans from the earliest start to the latest end, and its text is
 * the non-empty texts joined by a space, in time order. It keeps the list position of the first selected subtitle.
 * Returns null when fewer than two subtitles are selected.
 */
export const joinSubtitles = (
  events: SubtitleItem[],
  ids: Set<string>,
): { events: SubtitleItem[]; id: string } | null => {
  const selected = events.filter((event) => ids.has(event.id));
  if (selected.length < 2) return null;
  const byTime = [...selected].sort((a, b) => a.start - b.start);
  const joined: SubtitleItem = {
    ...selected[0],
    start: Math.min(...selected.map((event) => event.start)),
    end: Math.max(...selected.map((event) => event.end)),
    text: byTime
      .map((event) => event.text)
      .filter((text) => text.length > 0)
      .join(" "),
  };
  const keepIndex = events.findIndex((event) => ids.has(event.id));
  const next = events.flatMap((event, index) => {
    if (index === keepIndex) return [joined];
    return ids.has(event.id) ? [] : [event];
  });
  return { events: next, id: joined.id };
};

/** Adds incoming styles whose names aren't already defined. */
export const mergeMissingStyles = (
  styles: AssStyle[],
  incoming: AssStyle[],
): AssStyle[] => {
  const names = new Set(styles.map((style) => style.Name));
  const added = incoming.filter((style) => {
    if (names.has(style.Name)) return false;
    names.add(style.Name);
    return true;
  });
  return [...styles, ...added];
};

/** Serializes the given subtitles as a .ass document for the clipboard. */
export const subtitlesToClipboard = (
  items: SubtitleItem[],
  script: AssScript,
): string => {
  return serializeAss({ ...script, events: items });
};

/** Parses clipboard text as .ass. Returns no events when the text has no Dialogue lines. */
export const subtitlesFromClipboard = (text: string): AssScript => {
  return parseAss(text);
};

/**
 * One subtitle per non-empty line of plain text, all at 0:00 like pasting lyrics into Aegisub's
 * grid, so each can then be timed in turn.
 */
export const subtitlesFromPlainText = (
  text: string,
  style: string,
): SubtitleItem[] =>
  text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => createSubtitleItem({ start: 0, end: 0, style, text: line }));

/** Wraps the selected range with `open`/`close` tags and keeps the selection on the wrapped text. */
export const wrapSelection = (
  text: string,
  start: number,
  end: number,
  open: string,
  close: string,
): { text: string; start: number; end: number } => {
  const before = text.slice(0, start);
  const selected = text.slice(start, end);
  const after = text.slice(end);
  return {
    text: `${before}${open}${selected}${close}${after}`,
    start: start + open.length,
    end: end + open.length,
  };
};

/** Removes override tags so a subtitle can be shown as plain text. */
export const plainSubtitleText = (text: string): string => {
  return text
    .replace(/\{[^}]*\}/g, "")
    .replace(/\\N/gi, " ")
    .trim();
};

/** Visible characters, ignoring override tags and line breaks. */
export const visibleCharCount = (text: string): number => {
  const visible = text.replace(/\{[^}]*\}/g, "").replace(/\\[Nn]/g, "");
  return [...visible].length;
};

/** Visible characters in the longest line, ignoring override tags. Line breaks split the text into lines. */
export const longestLineLength = (text: string): number => {
  const lines = text.replace(/\{[^}]*\}/g, "").split(/\\[Nn]|\r?\n/);
  return Math.max(...lines.map((line) => [...line].length));
};

/** Characters per second, ignoring override tags and line breaks. Null when the duration is zero. */
export const subtitleCharsPerSecond = (item: SubtitleItem): number | null => {
  const seconds = (item.end - item.start) / 1000;
  if (seconds <= 0) return null;
  return Math.round(visibleCharCount(item.text) / seconds);
};

/** Reading-speed level for a CPS value. Null when there is no value or it is below the warning threshold. */
export const cpsLevel = (
  cps: number | null,
  thresholds: { warning: number; danger: number },
): "warning" | "danger" | null => {
  if (cps === null) return null;
  if (cps >= thresholds.danger) return "danger";
  if (cps >= thresholds.warning) return "warning";
  return null;
};

/**
 * Aegisub's "duplicate and shift": copies the selected lines and places the copies right after the
 * selection, moved forward by the selection's time span. With direction -1 ("shift backward") the copies
 * go before the selection and move earlier by the span, stopping at 0 ms. Returns the new list and the copy ids.
 */
export const duplicateShift = (
  events: SubtitleItem[],
  ids: Set<string>,
  direction: 1 | -1 = 1,
): { events: SubtitleItem[]; ids: string[] } => {
  const selected = events.filter((event) => ids.has(event.id));
  if (selected.length === 0) return { events, ids: [] };
  const earliest = Math.min(...selected.map((event) => event.start));
  const span = Math.max(...selected.map((event) => event.end)) - earliest;
  const offset = direction === 1 ? span : -Math.min(span, earliest);
  const copies = selected.map((event) =>
    createSubtitleItem({
      ...event,
      id: crypto.randomUUID(),
      start: event.start + offset,
      end: event.end + offset,
    }),
  );
  const indexes = events.flatMap((event, index) =>
    ids.has(event.id) ? [index] : [],
  );
  const result =
    direction === 1
      ? [
          ...events.slice(0, indexes[indexes.length - 1] + 1),
          ...copies,
          ...events.slice(indexes[indexes.length - 1] + 1),
        ]
      : [
          ...events.slice(0, indexes[0]),
          ...copies,
          ...events.slice(indexes[0]),
        ];
  return { events: result, ids: copies.map((copy) => copy.id) };
};

/**
 * Aegisub's "paste over": the selected lines, in list order, take the text, style, and other fields of
 * the source lines in order. Their own start and end times are kept. Extra source lines are ignored.
 */
export const pasteOverSubtitles = (
  events: SubtitleItem[],
  ids: Set<string>,
  source: SubtitleItem[],
): SubtitleItem[] => {
  let next = 0;
  return events.map((event) => {
    if (!ids.has(event.id) || next >= source.length) return event;
    const from = source[next++];
    return {
      ...event,
      layer: from.layer,
      style: from.style,
      name: from.name,
      marginL: from.marginL,
      marginR: from.marginR,
      marginV: from.marginV,
      effect: from.effect,
      text: from.text,
    };
  });
};

/** The nearest subtitle start or end after (direction 1) or before (-1) a time, or null when there is none. */
export const findBoundary = (
  events: SubtitleItem[],
  ms: number,
  direction: 1 | -1,
): number | null => {
  let best: number | null = null;
  for (const event of events) {
    for (const time of [event.start, event.end]) {
      const isCandidate = direction === 1 ? time > ms : time < ms;
      if (!isCandidate) continue;
      if (best === null || (direction === 1 ? time < best : time > best)) {
        best = time;
      }
    }
  }
  return best;
};

/** Returns the events ordered by start time, then end time. The sort is stable, so equal times keep their order. */
/**
 * Every non-comment subtitle that covers `ms`, in list order. Lines can overlap, so there can be several.
 */
export const subtitlesAtTime = (
  events: SubtitleItem[],
  ms: number,
): SubtitleItem[] =>
  events.filter(
    (event) => !event.comment && event.start <= ms && ms < event.end,
  );

export const sortByStart = (events: SubtitleItem[]): SubtitleItem[] =>
  [...events].sort((a, b) => a.start - b.start || a.end - b.end);

/**
 * Exchanges the text and style of two subtitles. Their timings stay where they are.
 * Returns the list unchanged unless both ids are present.
 */
export const swapSubtitleContent = (
  events: SubtitleItem[],
  firstId: string,
  secondId: string,
): SubtitleItem[] => {
  const first = events.find((event) => event.id === firstId);
  const second = events.find((event) => event.id === secondId);
  if (!first || !second || first === second) return events;
  return events.map((event) => {
    if (event.id === firstId)
      return { ...event, text: second.text, style: second.style };
    if (event.id === secondId)
      return { ...event, text: first.text, style: first.style };
    return event;
  });
};

/**
 * Inserts or removes a gap of `gapMs` between the selected subtitles. They are taken in start order: the first
 * stays put and each later one moves by another `gapMs`, so every gap between neighbours grows or shrinks by one step.
 * When removing, a subtitle never moves before the previous selected one ends or before zero, and keeps its duration.
 */
export const applyGaps = (
  events: SubtitleItem[],
  ids: Set<string>,
  gapMs: number,
  mode: "insert" | "remove",
): SubtitleItem[] => {
  const ordered = events
    .filter((event) => ids.has(event.id))
    .sort((a, b) => a.start - b.start || a.end - b.end);
  const moved = new Map<string, SubtitleItem>();
  let previousEnd = 0;
  ordered.forEach((event, index) => {
    const step = gapMs * index;
    if (mode === "insert") {
      moved.set(event.id, {
        ...event,
        start: event.start + step,
        end: event.end + step,
      });
      return;
    }
    const duration = event.end - event.start;
    const start = Math.max(event.start - step, previousEnd, 0);
    previousEnd = start + duration;
    moved.set(event.id, { ...event, start, end: previousEnd });
  });
  return events.map((event) => moved.get(event.id) ?? event);
};

/**
 * Flips the comment flag of the given subtitles. If any of them is not a comment yet, all become comments;
 * otherwise all stop being comments.
 */
export const toggleComment = (
  events: SubtitleItem[],
  ids: Set<string>,
): SubtitleItem[] => {
  const turnOn = events.some((event) => ids.has(event.id) && !event.comment);
  return events.map((event) =>
    ids.has(event.id) && event.comment !== turnOn
      ? { ...event, comment: turnOn }
      : event,
  );
};

/**
 * Extends the selected subtitles earlier by `leadInMs` and later by `leadOutMs`. An extension stops at the
 * nearest other subtitle, so lead time never creates an overlap, and never goes below zero.
 */
export const applyLeadInOut = (
  events: SubtitleItem[],
  ids: Set<string>,
  leadInMs: number,
  leadOutMs: number,
): SubtitleItem[] =>
  events.map((event) => {
    if (!ids.has(event.id)) return event;
    const others = events.filter((other) => other.id !== event.id);
    const previousEnd = Math.max(
      0,
      ...others.filter((o) => o.end <= event.start).map((o) => o.end),
    );
    const nextStart = Math.min(
      Infinity,
      ...others.filter((o) => o.start >= event.end).map((o) => o.start),
    );
    // Clamp toward the original times, so an already-overlapping subtitle never grows into more overlap.
    const start = Math.min(
      event.start,
      Math.max(event.start - leadInMs, previousEnd, 0),
    );
    const end = Math.max(event.end, Math.min(event.end + leadOutMs, nextStart));
    return start === event.start && end === event.end
      ? event
      : { ...event, start, end };
  });

/**
 * Moves the start or end of one subtitle by one video frame in `direction`, keeping the minimum length.
 * Uses the real frame times when there are any (VFR video), otherwise the constant frame grid at `fps`.
 */
export const nudgeFrame = (
  event: SubtitleItem,
  field: "start" | "end",
  direction: 1 | -1,
  fps: number,
  frameTimes: readonly number[] = [],
): SubtitleItem => {
  const step = (ms: number) =>
    frameTimes.length > 0
      ? (stepFrameInTimes(frameTimes, ms, direction) ?? ms)
      : stepFrame(ms, fps, direction);
  if (field === "start") {
    const start = Math.min(step(event.start), event.end - MIN_SUBTITLE_MS);
    return start === event.start
      ? event
      : { ...event, start: Math.max(0, start) };
  }
  const end = Math.max(step(event.end), event.start + MIN_SUBTITLE_MS);
  return end === event.end ? event : { ...event, end };
};

/**
 * Returns the override tags that color text with a `#RRGGBB` value, as [open, close].
 * ASS stores colors in BGR order, so the channels are reversed. Returns null for an invalid color.
 */
export const colorTags = (hex: string): [string, string] | null => {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return null;
  const rgb = match[1];
  const bgr =
    `${rgb.slice(4, 6)}${rgb.slice(2, 4)}${rgb.slice(0, 2)}`.toUpperCase();
  return [`{\\c&H${bgr}&}`, "{\\c}"];
};

export type SubtitleFilter = {
  query: string;
  /** Empty means every style. */
  styles: string[];
  hideComments: boolean;
};

export const isFilterActive = (filter: SubtitleFilter): boolean =>
  filter.query.trim() !== "" || filter.styles.length > 0 || filter.hideComments;

/** Subtitles matching the filter. The query matches the visible text, actor or effect, ignoring case. */
export const filterSubtitles = (
  events: SubtitleItem[],
  filter: SubtitleFilter,
): SubtitleItem[] => {
  if (!isFilterActive(filter)) return events;
  const query = filter.query.trim().toLocaleLowerCase();
  const styles = new Set(filter.styles);
  return events.filter(
    (event) =>
      !(filter.hideComments && event.comment) &&
      (styles.size === 0 || styles.has(event.style)) &&
      (!query ||
        [plainSubtitleText(event.text), event.name, event.effect].some(
          (field) => field.toLocaleLowerCase().includes(query),
        )),
  );
};

/** Shows ASS line breaks (\N) as real newlines for editing. */
export const assTextToDisplay = (text: string): string =>
  text.replace(/\\[Nn]/g, "\n");

/**
 * Replaces a line's visible text with a translation, keeping the override blocks at its start
 * (such as `{\an8}` or `{\pos(...)}`) so the typesetting survives. Newlines become \N.
 */
export const replaceVisibleText = (original: string, translation: string) => {
  const leadingTags = /^(?:\{[^}]*\})*/.exec(original)?.[0] ?? "";
  return leadingTags + translation.trim().replace(/\r?\n/g, "\\N");
};
