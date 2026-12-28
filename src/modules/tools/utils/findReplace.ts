import type { SubtitleItem } from "@/modules/ass/utils/types";

/** Ids to search within, or null for every subtitle. */
export type SearchScope = Set<string> | null;

const escapeRegExp = (text: string) =>
  text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Pattern for `query`. Plain text is escaped; regex is used as written and throws when invalid. */
const matcher = (query: string, matchCase: boolean, useRegex: boolean) =>
  new RegExp(useRegex ? query : escapeRegExp(query), matchCase ? "g" : "gi");

const inScope = (event: SubtitleItem, scope: SearchScope) =>
  scope === null || scope.has(event.id);

/** Number of non-overlapping, non-empty occurrences of `query` in `text`. */
export const countMatches = (
  text: string,
  query: string,
  matchCase: boolean,
  useRegex = false,
): number =>
  query
    ? [...text.matchAll(matcher(query, matchCase, useRegex))].filter(
        (match) => match[0] !== "",
      ).length
    : 0;

/** Ids of the subtitles in scope that contain `query`, in list order. */
export const findMatchingIds = (
  events: SubtitleItem[],
  query: string,
  matchCase: boolean,
  scope: SearchScope,
  useRegex = false,
): string[] =>
  events
    .filter(
      (event) =>
        inScope(event, scope) &&
        countMatches(event.text, query, matchCase, useRegex) > 0,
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
  useRegex = false,
): string | null => {
  const from = events.findIndex((event) => event.id === fromId);
  for (let step = 1; step <= events.length; step++) {
    const event = events[(from + step + events.length) % events.length];
    if (
      inScope(event, scope) &&
      countMatches(event.text, query, matchCase, useRegex) > 0
    )
      return event.id;
  }
  return null;
};

/**
 * Replaces every occurrence of `query` in subtitles within scope. Plain-text replacements are inserted as typed, so
 * ASS tags such as \N work. In regex mode the replacement can use $1, $&, etc. Returns the new list and the number
 * of replacements made.
 */
export const replaceInSubtitles = (
  events: SubtitleItem[],
  query: string,
  replacement: string,
  matchCase: boolean,
  scope: SearchScope,
  useRegex = false,
): { events: SubtitleItem[]; count: number } => {
  if (!query) return { events, count: 0 };
  let count = 0;
  const next = events.map((event) => {
    if (!inScope(event, scope)) return event;
    const pattern = matcher(query, matchCase, useRegex);
    let text = event.text;
    if (useRegex) {
      // A string replacement lets $1, $& and friends expand.
      count += [...text.matchAll(pattern)].length;
      text = text.replace(pattern, replacement);
    } else {
      text = text.replace(pattern, () => {
        count++;
        return replacement;
      });
    }
    return text === event.text ? event : { ...event, text };
  });
  return { events: count === 0 ? events : next, count };
};

/**
 * Splits `text` into alternating plain and matched parts, for highlighting occurrences of `query`. An invalid regex
 * highlights nothing, so the list still renders while the pattern is being typed.
 */
export const highlightSegments = (
  text: string,
  query: string,
  matchCase: boolean,
  useRegex = false,
): { text: string; match: boolean }[] => {
  if (!query) return [{ text, match: false }];
  let pattern: RegExp;
  try {
    pattern = matcher(query, matchCase, useRegex);
  } catch {
    return [{ text, match: false }];
  }
  const segments: { text: string; match: boolean }[] = [];
  let last = 0;
  for (const found of text.matchAll(pattern)) {
    if (found[0] === "") continue;
    const index = found.index ?? 0;
    if (index > last)
      segments.push({ text: text.slice(last, index), match: false });
    segments.push({ text: found[0], match: true });
    last = index + found[0].length;
  }
  if (last < text.length)
    segments.push({ text: text.slice(last), match: false });
  return segments;
};
