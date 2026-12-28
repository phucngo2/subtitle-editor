/**
 * Karaoke (\k) syllables, following Aegisub: every override block with a karaoke tag starts a new
 * syllable, and the text up to the next such block belongs to it. Durations are in centiseconds,
 * the unit ASS uses for \k.
 */

export type KaraokeTag = "k" | "kf" | "ko";

export type Syllable = {
  /** Duration in centiseconds. */
  duration: number;
  tag: KaraokeTag;
  /** Other override tags in the syllable's block, without braces, such as `\-paint`. */
  tags: string;
  /** Raw text up to the next karaoke block. Later non-karaoke blocks stay in it verbatim. */
  text: string;
};

export type KaraokeLine = {
  /** Text before the first karaoke block, such as `{\an8}`. */
  prefix: string;
  syllables: Syllable[];
};

const KARAOKE_TAG = /\\(kf|ko|K|k)(\d+(?:\.\d+)?)/g;

export const hasKaraoke = (text: string): boolean =>
  /\{[^}]*\\(?:kf|ko|K|k)\d/.test(text);

const normalizeTag = (tag: string): KaraokeTag =>
  tag === "K" || tag === "kf" ? "kf" : tag === "ko" ? "ko" : "k";

/** Splits ASS text into syllables. Text without karaoke tags becomes a prefix with no syllables. */
export const parseKaraoke = (text: string): KaraokeLine => {
  const line: KaraokeLine = { prefix: "", syllables: [] };
  const append = (raw: string) => {
    const last = line.syllables[line.syllables.length - 1];
    if (last) last.text += raw;
    else line.prefix += raw;
  };
  for (const [part, block] of text.matchAll(/\{([^}]*)\}|[^{]+|\{/g)) {
    if (block === undefined || !/\\(?:kf|ko|K|k)\d/.test(block)) {
      append(part);
      continue;
    }
    const tags = [...block.matchAll(KARAOKE_TAG)];
    const rest = block.replace(KARAOKE_TAG, "");
    tags.forEach(([, tag, value], index) => {
      line.syllables.push({
        duration: Math.max(0, Math.round(Number(value))),
        tag: normalizeTag(tag),
        // Other tags in the block belong to its first syllable.
        tags: index === 0 ? rest : "",
        text: "",
      });
    });
  }
  return line;
};

export const serializeKaraoke = (line: KaraokeLine): string =>
  line.prefix +
  line.syllables
    .map((syl) => `{\\${syl.tag}${syl.duration}${syl.tags}}${syl.text}`)
    .join("");

/** Text without override blocks, as shown on screen. */
export const visibleText = (text: string): string =>
  text
    .replace(/\{[^}]*\}/g, "")
    .replace(/\\h/g, " ")
    .replace(/\\N/gi, " ");

/** Start and end of each syllable in milliseconds, relative to the line start. */
export const syllableTimes = (
  line: KaraokeLine,
): { start: number; end: number }[] => {
  let at = 0;
  return line.syllables.map((syl) => {
    const start = at;
    at += syl.duration * 10;
    return { start, end: at };
  });
};

export const totalDuration = (line: KaraokeLine): number =>
  line.syllables.reduce((sum, syl) => sum + syl.duration, 0);

/** Splits `total` centiseconds over `count` parts, giving the remainder to the first parts. */
const distribute = (total: number, count: number): number[] => {
  const base = Math.floor(total / count);
  const extra = total - base * count;
  return Array.from({ length: count }, (_, i) => base + (i < extra ? 1 : 0));
};

/** Splits `total` in proportion to `weights`, so the parts still add up to `total`. */
const distributeByWeight = (total: number, weights: number[]): number[] => {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum === 0) return distribute(total, weights.length);
  let given = 0;
  let weightSoFar = 0;
  return weights.map((weight) => {
    weightSoFar += weight;
    const upTo = Math.round((total * weightSoFar) / sum);
    const part = upTo - given;
    given = upTo;
    return part;
  });
};

const VOWELS = new Set(["a", "e", "i", "o", "u"]);
const isLatinLetter = (char: string) => /[a-z]/i.test(char);

/**
 * Splits a romanized Japanese word into morae: "zutto" → zu, t, to; "konnichiwa" → ko, n, ni, chi,
 * wa. Words with non-Latin letters fall back to single characters.
 */
export const splitRomaji = (word: string): string[] => {
  const chars = Array.from(word);
  if (chars.some((char) => /\p{L}/u.test(char) && !isLatinLetter(char)))
    return chars;
  const parts: string[] = [];
  let i = 0;
  while (i < chars.length) {
    const lower = chars[i].toLowerCase();
    const next = chars[i + 1]?.toLowerCase();
    let length: number;
    if (!isLatinLetter(lower)) {
      // Punctuation and apostrophes stay with the previous mora.
      if (parts.length) {
        parts[parts.length - 1] += chars[i];
        i += 1;
        continue;
      }
      length = 1;
    } else if (VOWELS.has(lower)) {
      length = 1;
    } else if (
      lower === "n" &&
      (next === undefined || (!VOWELS.has(next) && next !== "y"))
    ) {
      length = 1;
    } else if (next === lower) {
      // A doubled consonant is a mora of its own ("t" in "zutto").
      length = 1;
    } else {
      let end = i;
      while (
        end < chars.length &&
        isLatinLetter(chars[end]) &&
        !VOWELS.has(chars[end].toLowerCase())
      )
        end += 1;
      length =
        end < chars.length && isLatinLetter(chars[end]) ? end - i + 1 : end - i;
    }
    parts.push(chars.slice(i, i + length).join(""));
    i += length;
  }
  return parts;
};

export type SplitMode = "words" | "romaji" | "characters";

/**
 * Turns plain line text into karaoke with equal syllable durations that add up to the line length.
 * Leading override blocks are kept as the prefix; spaces stay at the end of the syllable before them.
 */
export const createKaraoke = (
  text: string,
  mode: SplitMode,
  durationMs: number,
  /** Shares the time by syllable length, like Aegisub's automatic split at spaces, instead of equally. */
  byLength = false,
): KaraokeLine => {
  const prefix = /^(?:\{[^}]*\})*/.exec(text)?.[0] ?? "";
  const body = text.slice(prefix.length).replace(/\{[^}]*\}/g, "");
  const leading = /^\s*/.exec(body)?.[0] ?? "";
  const pieces: string[] = [];
  for (const [word] of body.slice(leading.length).matchAll(/\S+\s*/g)) {
    const trimmed = word.trimEnd();
    const space = word.slice(trimmed.length);
    const parts =
      mode === "words"
        ? [trimmed]
        : mode === "romaji"
          ? splitRomaji(trimmed)
          : Array.from(trimmed);
    parts[parts.length - 1] += space;
    pieces.push(...parts);
  }
  if (pieces.length === 0) return { prefix: prefix + body, syllables: [] };
  const totalCs = Math.max(0, Math.round(durationMs / 10));
  const durations = byLength
    ? distributeByWeight(
        totalCs,
        pieces.map((piece) => Array.from(piece).length),
      )
    : distribute(totalCs, pieces.length);
  return {
    prefix: prefix + leading,
    syllables: pieces.map((piece, i) => ({
      duration: durations[i],
      tag: "k",
      tags: "",
      text: piece,
    })),
  };
};

/** Removes karaoke tags, keeping the text and any other override tags. */
export const stripKaraoke = (text: string): string =>
  text.replace(/\{([^}]*)\}/g, (_, block: string) => {
    const rest = block.replace(KARAOKE_TAG, "").replace(/\\-[^\\}]*/g, "");
    return rest ? `{${rest}}` : "";
  });

/** Merges a syllable with the next one; the durations add up. */
export const joinSyllables = (
  line: KaraokeLine,
  index: number,
): KaraokeLine => {
  const a = line.syllables[index];
  const b = line.syllables[index + 1];
  if (!a || !b) return line;
  const merged: Syllable = {
    ...a,
    duration: a.duration + b.duration,
    text: a.text + (b.tags ? `{${b.tags}}` : "") + b.text,
  };
  return {
    ...line,
    syllables: [
      ...line.syllables.slice(0, index),
      merged,
      ...line.syllables.slice(index + 2),
    ],
  };
};

/** Merges syllables `from` to `to` (inclusive) into one, like Aegisub's Join. */
export const joinRange = (
  line: KaraokeLine,
  from: number,
  to: number,
): KaraokeLine => {
  let result = line;
  for (let i = Math.min(from, to); i < Math.max(from, to); i++)
    result = joinSyllables(result, Math.min(from, to));
  return result;
};

/** Raw index in `text` of the visible character at `visibleIndex`, skipping override blocks. */
const rawIndexOf = (text: string, visibleIndex: number): number => {
  let seen = 0;
  let i = 0;
  while (i < text.length) {
    if (text[i] === "{") {
      const close = text.indexOf("}", i);
      if (close !== -1) {
        i = close + 1;
        continue;
      }
    }
    if (seen === visibleIndex) return i;
    seen += 1;
    i += 1;
  }
  return text.length;
};

/**
 * Splits a syllable before its visible character `at`. The duration is shared by the number of
 * visible characters on each side, so the new boundary lands roughly where the text does.
 */
export const splitSyllable = (
  line: KaraokeLine,
  index: number,
  at: number,
): KaraokeLine => {
  const syl = line.syllables[index];
  if (!syl) return line;
  const visibleLength = visibleText(syl.text).length;
  if (at <= 0 || at >= visibleLength) return line;
  const raw = rawIndexOf(syl.text, at);
  const firstDuration = Math.round((syl.duration * at) / visibleLength);
  const first: Syllable = {
    ...syl,
    duration: firstDuration,
    text: syl.text.slice(0, raw),
  };
  const second: Syllable = {
    duration: syl.duration - firstDuration,
    tag: syl.tag,
    tags: "",
    text: syl.text.slice(raw),
  };
  return {
    ...line,
    syllables: [
      ...line.syllables.slice(0, index),
      first,
      second,
      ...line.syllables.slice(index + 1),
    ],
  };
};

/**
 * Moves the boundary after syllable `index` to `cs` centiseconds from the line start. The
 * neighbours share the change, so the line's total length is kept.
 */
export const setSyllableBoundary = (
  line: KaraokeLine,
  index: number,
  cs: number,
): KaraokeLine => {
  const a = line.syllables[index];
  const b = line.syllables[index + 1];
  if (!a || !b) return line;
  const before = line.syllables
    .slice(0, index)
    .reduce((sum, syl) => sum + syl.duration, 0);
  const pairTotal = a.duration + b.duration;
  const duration = Math.min(pairTotal, Math.max(0, Math.round(cs) - before));
  const syllables = [...line.syllables];
  syllables[index] = { ...a, duration };
  syllables[index + 1] = { ...b, duration: pairTotal - duration };
  return { ...line, syllables };
};

/** Scales the durations so they add up to `totalCs`, keeping their proportions. */
export const fitKaraoke = (line: KaraokeLine, totalCs: number): KaraokeLine => {
  const current = totalDuration(line);
  const count = line.syllables.length;
  if (count === 0) return line;
  const target = Math.max(0, Math.round(totalCs));
  const scaled =
    current === 0
      ? distribute(target, count)
      : line.syllables.map((syl) =>
          Math.floor((syl.duration * target) / current),
        );
  // Rounding leftovers go to the longest syllables first, so short ones keep their length.
  let leftover = target - scaled.reduce((sum, value) => sum + value, 0);
  const order = scaled
    .map((value, i) => ({ value, i }))
    .sort((a, b) => b.value - a.value);
  for (let k = 0; leftover > 0; k = (k + 1) % count, leftover -= 1)
    scaled[order[k].i] += 1;
  return {
    ...line,
    syllables: line.syllables.map((syl, i) => ({
      ...syl,
      duration: scaled[i],
    })),
  };
};

export const setKaraokeTag = (
  line: KaraokeLine,
  tag: KaraokeTag,
): KaraokeLine => ({
  ...line,
  syllables: line.syllables.map((syl) => ({ ...syl, tag })),
});

const INLINE_FX = /\\-([^\\}]*)/;

/**
 * The inline-fx name of each syllable. An `\-name` tag applies to its syllable and the ones after
 * it until the next inline-fx tag; every line starts with none.
 */
export const inlineFxOf = (line: KaraokeLine): string[] => {
  let current = "";
  return line.syllables.map((syl) => {
    const match = INLINE_FX.exec(syl.tags);
    if (match) current = match[1];
    return current;
  });
};

/** Sets or clears the `\-name` tag on one syllable. */
export const setInlineFx = (
  line: KaraokeLine,
  index: number,
  name: string,
): KaraokeLine => {
  const syl = line.syllables[index];
  if (!syl) return line;
  const cleaned = syl.tags.replace(new RegExp(INLINE_FX, "g"), "");
  const trimmed = name.trim().replace(/[\\{}\s]/g, "");
  const syllables = [...line.syllables];
  syllables[index] = {
    ...syl,
    tags: cleaned + (trimmed ? `\\-${trimmed}` : ""),
  };
  return { ...line, syllables };
};

/** A syllable after the furigana and multi-highlight syntax is applied, like karaskel's. */
export type KaraskelSyllable = {
  index: number;
  /** Visible main text, without override tags or furigana. */
  text: string;
  /** Override tags of the first part, without the karaoke and inline-fx tags. */
  tags: string;
  start: number;
  end: number;
  /** Duration in centiseconds. */
  kdur: number;
  tag: KaraokeTag;
  inlineFx: string;
  /** Each joined part's timing; more than one when `#` syllables extend this one. */
  highlights: { start: number; end: number }[];
};

export type FuriganaSyllable = {
  /** Index of the main syllable this furigana belongs to. */
  syllable: number;
  text: string;
  start: number;
  end: number;
  kdur: number;
  /** "!" or "<" starts a new furigana group; "<" also lets it extend left of the main text. */
  groupBreak: "" | "!" | "<";
};

const FURI_SEPARATOR = /[|｜]/;
const isMultiMarker = (text: string) => /^[#＃]$/.test(text);

/**
 * Applies the furigana (`main|furi`) and multi-highlight (`#`) syntax. A `#` syllable joins the one
 * before it; its time is added to that syllable and its furigana, if any, becomes a furigana
 * syllable of its own.
 */
export const karaskelSyllables = (
  line: KaraokeLine,
): { syllables: KaraskelSyllable[]; furigana: FuriganaSyllable[] } => {
  const times = syllableTimes(line);
  const fx = inlineFxOf(line);
  const syllables: KaraskelSyllable[] = [];
  const furigana: FuriganaSyllable[] = [];
  line.syllables.forEach((syl, i) => {
    const raw = visibleText(syl.text);
    const [main, furi] = raw.split(FURI_SEPARATOR, 2) as [string, string?];
    const { start, end } = times[i];
    const last = syllables[syllables.length - 1];
    let owner: number;
    if (isMultiMarker(main.trim()) && last) {
      last.end = end;
      last.kdur += syl.duration;
      last.highlights.push({ start, end });
      owner = last.index;
    } else {
      owner = syllables.length;
      syllables.push({
        index: owner,
        text: main,
        tags: syl.tags.replace(new RegExp(INLINE_FX, "g"), ""),
        start,
        end,
        kdur: syl.duration,
        tag: syl.tag,
        inlineFx: fx[i],
        highlights: [{ start, end }],
      });
    }
    if (furi !== undefined && furi !== "") {
      const marker = /^[!！<＜]/.exec(furi)?.[0];
      furigana.push({
        syllable: owner,
        text: marker ? furi.slice(1) : furi,
        start,
        end,
        kdur: syl.duration,
        groupBreak: !marker ? "" : /[<＜]/.test(marker) ? "<" : "!",
      });
    }
  });
  return { syllables, furigana };
};
