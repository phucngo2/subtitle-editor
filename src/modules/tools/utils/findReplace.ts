import type { SubtitleItem } from "@/modules/ass/utils/types";

/** Ids to search within, or null for every subtitle. */
export type SearchScope = Set<string> | null;

const escapeRegExp = (text: string) =>
  text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const matcher = (query: string, matchCase: boolean) =>
  new RegExp(escapeRegExp(query), matchCase ? "g" : "gi");

const inScope = (event: SubtitleItem, scope: SearchScope) =>
  scope === null || scope.has(event.id);

/** Number of non-overlapping occurrences of `query` in `text`. */
export const countMatches = (
  text: string,
  query: string,
  matchCase: boolean,
): number => (query ? [...text.matchAll(matcher(query, matchCase))].length : 0);

/** Ids of the subtitles in scope that contain `query`, in list order. */
export const findMatchingIds = (
  events: SubtitleItem[],
  query: string,
  matchCase: boolean,
  scope: SearchScope,
): string[] =>
  events
    .filter(
      (event) =>
        inScope(event, scope) && countMatches(event.text, query, matchCase) > 0,
    )
    .map((event) => event.id);

/**
 * Next subtitle in scope, after `fromId` and wrapping around, that contains `query`.
 * `fromId` itself is checked last. Returns null when nothing matches.
 */
export const findNextMatchId = (
  events: SubtitleItem[],
  query: string,
  matchCase: boolean,
  scope: SearchScope,
  fromId: string | null,
): string | null => {
  const from = events.findIndex((event) => event.id === fromId);
  for (let step = 1; step <= events.length; step++) {
    const event = events[(from + step + events.length) % events.length];
    if (inScope(event, scope) && countMatches(event.text, query, matchCase) > 0)
      return event.id;
  }
  return null;
};

/**
 * Replaces every occurrence of `query` in subtitles within scope. `replacement` is inserted as typed, so ASS tags
 * such as \N work. Returns the new list and the number of replacements made.
 */
export const replaceInSubtitles = (
  events: SubtitleItem[],
  query: string,
  replacement: string,
  matchCase: boolean,
  scope: SearchScope,
): { events: SubtitleItem[]; count: number } => {
  if (!query) return { events, count: 0 };
  let count = 0;
  const next = events.map((event) => {
    if (!inScope(event, scope)) return event;
    const text = event.text.replace(matcher(query, matchCase), () => {
      count++;
      return replacement;
    });
    return text === event.text ? event : { ...event, text };
  });
  return { events: count === 0 ? events : next, count };
};

/** Splits `text` into alternating plain and matched parts, for highlighting occurrences of `query`. */
export const highlightSegments = (
  text: string,
  query: string,
  matchCase: boolean,
): { text: string; match: boolean }[] => {
  if (!query) return [{ text, match: false }];
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // split() with a capture group puts the matches at odd indexes.
  return text
    .split(new RegExp(`(${escaped})`, matchCase ? "" : "i"))
    .map((part, index) => ({ text: part, match: index % 2 === 1 }))
    .filter((part) => part.text !== "");
};
