import type { SubtitleItem } from "@/modules/ass/utils/types";

export type SelectionCombine = "replace" | "add" | "narrow";

export type SelectionQuery = {
  /** Text to find in the subtitle text. Empty means no text filter. */
  text: string;
  /** Treat `text` as a regular expression instead of plain text. */
  useRegex: boolean;
  matchCase: boolean;
  /** Exact style name. Empty means any style. */
  style: string;
  /** Case-insensitive part of the actor (Name field). Empty means any. */
  actor: string;
  /** Case-insensitive part of the effect field. Empty means any. */
  effect: string;
  /** Layer number, or null for any layer. */
  layer: number | null;
  /** Keeps subtitles that overlap this millisecond range, or null for any time. */
  range: { start: number; end: number } | null;
  includeComments: boolean;
};

export const DEFAULT_SELECTION_QUERY: SelectionQuery = {
  text: "",
  useRegex: false,
  matchCase: false,
  style: "",
  actor: "",
  effect: "",
  layer: null,
  range: null,
  includeComments: true,
};

const escapeRegExp = (text: string) =>
  text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Builds the text matcher. Throws the regex error when `useRegex` is on and the pattern is invalid, so the
 * dialog can show it.
 */
const textMatcher = (query: SelectionQuery): RegExp | null => {
  if (!query.text) return null;
  const source = query.useRegex ? query.text : escapeRegExp(query.text);
  return new RegExp(source, query.matchCase ? "" : "i");
};

/** Returns the regex error message for `pattern`, or null when it is valid or not a regex. */
export const getRegexError = (
  pattern: string,
  useRegex: boolean,
): string | null => {
  if (!useRegex || !pattern) return null;
  try {
    new RegExp(pattern);
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : "Invalid pattern";
  }
};

const containsIgnoreCase = (value: string, part: string) =>
  value.toLowerCase().includes(part.toLowerCase());

/** True when the subtitle passes every filter in `query`. */
export const matchesSelectionQuery = (
  event: SubtitleItem,
  query: SelectionQuery,
  matcher: RegExp | null = textMatcher(query),
): boolean => {
  if (event.comment && !query.includeComments) return false;
  if (matcher && !matcher.test(event.text)) return false;
  if (query.style && event.style !== query.style) return false;
  if (query.actor && !containsIgnoreCase(event.name, query.actor)) return false;
  if (query.effect && !containsIgnoreCase(event.effect, query.effect))
    return false;
  if (query.layer !== null && event.layer !== query.layer) return false;
  if (query.range) {
    const { start, end } = query.range;
    if (event.start >= end || event.end <= start) return false;
  }
  return true;
};

/**
 * Ids of the subtitles matching `query`, in list order.
 * Throws when the regex is invalid.
 */
export const selectByQuery = (
  events: SubtitleItem[],
  query: SelectionQuery,
): string[] => {
  const matcher = textMatcher(query);
  return events
    .filter((event) => matchesSelectionQuery(event, query, matcher))
    .map((event) => event.id);
};

/**
 * Combines the current selection with the matched ids. "replace" uses only the matches, "add" unions them, and
 * "narrow" keeps the current selection items that also match. Result order follows `events`.
 */
export const combineSelection = (
  events: SubtitleItem[],
  current: string[],
  matched: string[],
  mode: SelectionCombine,
): string[] => {
  if (mode === "replace") return matched;
  const currentSet = new Set(current);
  const matchedSet = new Set(matched);
  if (mode === "add") {
    return events
      .filter((event) => currentSet.has(event.id) || matchedSet.has(event.id))
      .map((event) => event.id);
  }
  return current.filter((id) => matchedSet.has(id));
};
