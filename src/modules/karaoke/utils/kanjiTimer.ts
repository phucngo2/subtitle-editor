import type { SubtitleItem } from "@/modules/ass/utils/types";
import { parseKaraoke, visibleText } from "./karaoke";
import { isKana, kanaToRomaji, romajiToKana } from "./kana";

/**
 * Logic for Aegisub's Kanji Timer. A source line's syllables (in centiseconds) are grouped and assigned to
 * groups of visible characters in a destination line, which gets a \k tag per group. Override blocks in the
 * destination keep the tags before their first karaoke tag; that tag and everything after it is dropped.
 */

export type SourceSyllable = {
  /** Duration in centiseconds. */
  cs: number;
  /** Visible text, for display. */
  text: string;
};

export type DestToken = {
  /** Raw text as it appears in the destination line. */
  raw: string;
  /** Visible character or line-break code that takes timing; null for override blocks. */
  unit: string | null;
};

export type KanjiGroup = {
  /** Number of visible destination units the group covers. */
  units: number;
  /** Number of source syllables the group uses. */
  syllables: number;
  /** Duration of the group in centiseconds. */
  cs: number;
};

export type KanjiState = {
  source: SourceSyllable[];
  tokens: DestToken[];
  /** Number of visible destination units. */
  unitCount: number;
  groups: KanjiGroup[];
  /** Highlight length in source syllables, starting at the first unused one. */
  srcLen: number;
  /** Highlight length in destination units, starting at the first untimed one. */
  dstLen: number;
};

const KARAOKE_TAG = /\\(?:kf|ko|K|k)\d+(?:\.\d+)?/g;
const DEST_TOKEN = /\{[^}]*\}|\\[Nnh]|./gsu;

/** Source syllables of a line. A line without karaoke tags counts as one syllable over its whole duration. */
export const sourceSyllables = (
  text: string,
  durationMs: number,
): SourceSyllable[] => {
  const line = parseKaraoke(text);
  if (line.syllables.length > 0)
    return line.syllables.map((syllable) => ({
      cs: Math.round(syllable.duration),
      text: visibleText(syllable.text),
    }));
  return [{ cs: Math.round(durationMs / 10), text: visibleText(text) }];
};

/** Non-comment lines with the given style, in start-time order. */
export const linesForStyle = (
  events: SubtitleItem[],
  style: string,
): SubtitleItem[] =>
  events
    .filter(
      (event) => !event.comment && event.style === style && event.text !== "",
    )
    .sort((a, b) => a.start - b.start);

/** Keeps the tags before the first karaoke tag of an override block. */
const trimFromKaraoke = (block: string): string => {
  const inner = block.slice(1, -1);
  const index = inner.search(KARAOKE_TAG);
  return index < 0 ? block : `{${inner.slice(0, index)}}`;
};

/** Splits destination text into override blocks and visible units, dropping karaoke tags and tags after them. */
export const destinationTokens = (text: string): DestToken[] => {
  const tokens: DestToken[] = [];
  for (const match of text.matchAll(DEST_TOKEN)) {
    const token = match[0];
    if (token.startsWith("{")) {
      const raw = trimFromKaraoke(token);
      if (raw !== "{}") tokens.push({ raw, unit: null });
    } else {
      tokens.push({ raw: token, unit: token });
    }
  }
  return tokens;
};

const countUnits = (tokens: DestToken[]) =>
  tokens.filter((token) => token.unit !== null).length;

export const createKanjiState = (
  source: SourceSyllable[],
  destText: string,
): KanjiState => {
  const tokens = destinationTokens(destText);
  return {
    source,
    tokens,
    unitCount: countUnits(tokens),
    groups: [],
    srcLen: 1,
    dstLen: 1,
  };
};

/** How much of each line is timed so far. */
export const kanjiProgress = (state: KanjiState) => {
  const srcUsed = state.groups.reduce((sum, group) => sum + group.syllables, 0);
  const dstDone = state.groups.reduce((sum, group) => sum + group.units, 0);
  return {
    srcRemaining: state.source.length - srcUsed,
    dstRemaining: state.unitCount - dstDone,
    srcUsed,
    dstDone,
    complete: dstDone >= state.unitCount,
  };
};

/** Changes the highlight length by one, keeping it within the unused part of its line. */
export const adjustHighlight = (
  state: KanjiState,
  target: "source" | "destination",
  delta: 1 | -1,
): KanjiState => {
  const { srcRemaining, dstRemaining } = kanjiProgress(state);
  if (target === "source") {
    const srcLen = Math.min(Math.max(1, state.srcLen + delta), srcRemaining);
    return { ...state, srcLen };
  }
  const dstLen = Math.min(Math.max(1, state.dstLen + delta), dstRemaining);
  return { ...state, dstLen };
};

/** Whether the highlighted source and destination can form a group. */
export const canAcceptGroup = (state: KanjiState): boolean => {
  const { srcRemaining, dstRemaining } = kanjiProgress(state);
  return srcRemaining > 0 && dstRemaining > 0;
};

/** Assigns the highlighted source syllables to the highlighted destination units as one group. */
export const acceptGroup = (state: KanjiState): KanjiState => {
  if (!canAcceptGroup(state)) return state;
  const { srcUsed, srcRemaining, dstRemaining } = kanjiProgress(state);
  const syllables = Math.min(state.srcLen, srcRemaining);
  const cs = state.source
    .slice(srcUsed, srcUsed + syllables)
    .reduce((sum, syllable) => sum + syllable.cs, 0);
  const units = Math.min(state.dstLen, dstRemaining);
  const groups = [...state.groups, { units, syllables, cs }];
  const next = { ...state, groups };
  const after = kanjiProgress(next);
  return {
    ...next,
    srcLen: Math.min(1, after.srcRemaining),
    dstLen: Math.min(1, after.dstRemaining),
  };
};

/** Removes the last group and restores the highlight that produced it. */
export const undoGroup = (state: KanjiState): KanjiState => {
  const last = state.groups[state.groups.length - 1];
  if (!last) return state;
  return {
    ...state,
    groups: state.groups.slice(0, -1),
    srcLen: last.syllables,
    dstLen: last.units,
  };
};

export type KaraokeMatch = {
  /** Number of source syllables to highlight. */
  sourceLength: number;
  /** Number of destination characters to highlight. */
  destinationLength: number;
};

/** Case and accent insensitive form of a character, so "Ka" and "ka" or "é" and "e" compare equal. */
const foldChar = (char: string) =>
  char.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const KANA_SEARCH_MAX_CHARS = 5;
const DEST_LOOKAHEAD_MAX = 3;

/**
 * Port of Aegisub's AutoMatchKaraoke. Matches romanized source syllables against kana in the destination to
 * suggest how many syllables and characters belong together. Returns zero lengths only for empty input.
 */
export const autoMatchKaraoke = (
  sources: string[],
  dest: string,
): KaraokeMatch => {
  const result: KaraokeMatch = { sourceLength: 0, destinationLength: 0 };
  if (sources.length === 0) return result;
  result.sourceLength = 1;

  const d = Array.from(dest);
  const s = Array.from(sources[0].toLowerCase());
  let di = 0;
  let si = 0;
  const isSpace = (char: string) => /^\s$/u.test(char);

  /** Skips whitespace on both sides. Returns true when the match is finished. */
  const eatWhitespace = (): boolean => {
    while (si < s.length && isSpace(s[si])) si += 1;
    while (di < d.length && isSpace(d[di])) {
      di += 1;
      result.destinationLength += 1;
    }
    if (di >= d.length) {
      result.sourceLength = sources.length;
      return true;
    }
    return si >= s.length;
  };

  if (eatWhitespace()) return result;

  // Matching characters and romanized kana advance both sides together.
  while (si < s.length) {
    while (si < s.length && foldChar(s[si]) === foldChar(d[di])) {
      si += 1;
      di += 1;
      result.destinationLength += 1;
      if (eatWhitespace()) return result;
    }

    let matched = false;
    const sourceRest = s.slice(si).join("");
    for (const { kana, romaji } of romajiToKana(sourceRest)) {
      if (!d.slice(di).join("").startsWith(kana)) continue;
      si += romaji.length;
      const count = Array.from(kana).length;
      result.destinationLength += count;
      di += count;
      if (eatWhitespace()) return result;
      matched = true;
      break;
    }
    if (!matched) break;
  }

  // One destination character left: it takes every remaining syllable.
  if (di === d.length - 1) {
    result.sourceLength = sources.length;
    result.destinationLength += 1;
    return result;
  }

  // Look ahead a few characters for a kana that matches a later syllable. Each destination character can
  // cover at most KANA_SEARCH_MAX_CHARS syllables.
  for (let lookahead = 0; lookahead < DEST_LOOKAHEAD_MAX; lookahead += 1) {
    di += 1;
    if (di >= d.length) break;
    const current = d[di];
    if (!isKana(current)) continue;

    const translit = [
      ...(di + 1 < d.length ? kanaToRomaji(d[di] + d[di + 1]) : []),
      ...kanaToRomaji(current),
    ];
    const maxSyllables = (lookahead + 1) * KANA_SEARCH_MAX_CHARS;
    let position = 0;
    for (const syllable of sources) {
      if (syllable.trim() === "") continue;
      position += 1;
      if (position === 1) continue;
      if (position > maxSyllables) break;

      const lower = syllable.toLowerCase();
      if (!(
        syllable.startsWith(current) ||
        translit.some((reading) => lower.startsWith(reading))
      ))
        continue;

      // The syllable right after the current one matched, so everything up to it belongs to the current one.
      if (position === 2) {
        result.destinationLength += lookahead + 1;
        return result;
      }

      // A match further ahead: spread the characters evenly across the syllables.
      result.destinationLength += 1;
      result.sourceLength = Math.round((position - 1) / (lookahead + 1) + 0.5);
      return result;
    }
  }

  result.destinationLength = Math.max(result.destinationLength, 1);
  return result;
};

/** Sets the highlight to Aegisub's suggestion for the unused part of the line. */
export const suggestHighlight = (state: KanjiState): KanjiState => {
  const { srcRemaining, dstRemaining, srcUsed, dstDone } = kanjiProgress(state);
  const visible = state.tokens
    .filter((token) => token.unit !== null)
    .map((token) => token.unit as string)
    .slice(dstDone)
    .join("");
  const sources = state.source.slice(srcUsed).map((syllable) => syllable.text);
  const match = autoMatchKaraoke(sources, visible);
  return {
    ...state,
    srcLen: Math.min(Math.max(1, match.sourceLength), srcRemaining),
    dstLen: Math.min(Math.max(1, match.destinationLength), dstRemaining),
  };
};

/** Source and destination text of each group, in order, for display. */
export const groupTexts = (
  state: KanjiState,
): { source: string; destination: string }[] => {
  const units = state.tokens
    .filter((token) => token.unit !== null)
    .map((token) => token.unit as string);
  let srcStart = 0;
  let unitStart = 0;
  return state.groups.map((group) => {
    const source = state.source
      .slice(srcStart, srcStart + group.syllables)
      .map((syllable) => syllable.text)
      .join("");
    const destination = units
      .slice(unitStart, unitStart + group.units)
      .join("");
    srcStart += group.syllables;
    unitStart += group.units;
    return { source, destination };
  });
};

/** Builds the destination text with a \k tag before each group. Only meaningful once every unit is timed. */
export const applyKanji = (state: KanjiState): string => {
  const groupStarts = new Map<number, number>();
  let unit = 0;
  for (const group of state.groups) {
    groupStarts.set(unit, group.cs);
    unit += group.units;
  }
  let out = "";
  let index = 0;
  for (const token of state.tokens) {
    if (token.unit === null) {
      out += token.raw;
      continue;
    }
    const cs = groupStarts.get(index);
    if (cs !== undefined) out += `{\\k${cs}}`;
    out += token.raw;
    index += 1;
  }
  return out;
};
