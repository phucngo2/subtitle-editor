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

const wordSegmenter =
  typeof Intl !== "undefined" && "Segmenter" in Intl
    ? new Intl.Segmenter(undefined, { granularity: "word" })
    : null;

/**
 * Splits a run of text without spaces into words with the browser's word segmenter, so Japanese
 * and Chinese lines split into words too. Punctuation stays with the word before it. Without
 * segmenter support the run stays whole.
 */
export const splitWords = (run: string): string[] => {
  if (!wordSegmenter) return [run];
  const words: string[] = [];
  for (const { segment, isWordLike } of wordSegmenter.segment(run)) {
    if (isWordLike || words.length === 0) words.push(segment);
    else words[words.length - 1] += segment;
  }
  return words.length > 0 ? words : [run];
};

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
        ? splitWords(trimmed)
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

/**
 * Times syllables from tap marks, like Aegisub's karaoke timing by ear. `endsMs[i]` is where
 * syllable i ends, from the line start. Marks are clamped so they never go backwards or past the
 * line, and syllables without a mark share whatever time is left. The total stays the line length.
 */
export const applyTapMarks = (
  line: KaraokeLine,
  endsMs: number[],
  lineDurationMs: number,
): KaraokeLine => {
  const totalCs = Math.max(0, Math.round(lineDurationMs / 10));
  const count = line.syllables.length;
  const marked: number[] = [];
  let previous = 0;
  for (const ms of endsMs.slice(0, count)) {
    const cs = Math.min(totalCs, Math.max(previous, Math.round(ms / 10)));
    marked.push(cs - previous);
    previous = cs;
  }
  const rest = distribute(
    totalCs - previous,
    Math.max(1, count - marked.length),
  );
  const durations =
    marked.length >= count
      ? // The last syllable runs to the line end, as Aegisub extends it.
        marked.map((value, i) =>
          i === count - 1 ? value + totalCs - previous : value,
        )
      : [...marked, ...rest.slice(0, count - marked.length)];
  return {
    ...line,
    syllables: line.syllables.map((syl, i) => ({
      ...syl,
      duration: durations[i],
    })),
  };
};

// ---- Furigana editing ---------------------------------------------------------------------------

const FURI_SEPARATOR_CHAR = /[|｜]/;

/** Raw offset in `text` where each syllable's text starts, in the same order as parseKaraoke. */
const syllableTextStarts = (text: string): number[] => {
  const starts: number[] = [];
  for (const match of text.matchAll(/\{([^}]*)\}|[^{]+|\{/g)) {
    const block = match[1];
    if (block === undefined || !/\\(?:kf|ko|K|k)\d/.test(block)) continue;
    const end = (match.index ?? 0) + match[0].length;
    for (const _tag of block.matchAll(KARAOKE_TAG)) starts.push(end);
  }
  return starts;
};

/** Offset of the `|` that starts a syllable's furigana, ignoring override blocks; -1 when it has none. */
const furiganaSeparator = (sylText: string): number => {
  let inBlock = false;
  for (let i = 0; i < sylText.length; i++) {
    const char = sylText[i];
    if (char === "{") inBlock = true;
    else if (char === "}") inBlock = false;
    else if (!inBlock && FURI_SEPARATOR_CHAR.test(char)) return i;
  }
  return -1;
};

/** Length of a syllable's main text, before any furigana. */
const mainLength = (sylText: string) => {
  const separator = furiganaSeparator(sylText);
  return separator === -1 ? sylText.length : separator;
};

/** Drops a syllable's furigana but keeps its trailing spaces, so word spacing survives. */
const withoutFurigana = (sylText: string) => {
  const separator = furiganaSeparator(sylText);
  if (separator === -1) return sylText;
  return sylText.slice(0, separator) + (/\s*$/.exec(sylText)?.[0] ?? "");
};

/**
 * Moves a raw offset out of an override block or the middle of an escape such as `\N`, so a
 * selection edge never cuts through a tag. `forward` moves to the end, otherwise to the start.
 */
const snapOffset = (text: string, offset: number, forward: boolean): number => {
  const open = text.lastIndexOf("{", offset - 1);
  const close = text.lastIndexOf("}", offset - 1);
  if (open > close) {
    const end = text.indexOf("}", offset);
    if (end !== -1) return forward ? end + 1 : open;
  }
  if (text[offset - 1] === "\\" && /[Nnh]/.test(text[offset] ?? ""))
    return forward ? offset + 1 : offset - 1;
  return offset;
};

/** Splits syllable `index` at a raw offset in its text, sharing the time by visible length. */
const splitAtRaw = (
  line: KaraokeLine,
  index: number,
  at: number,
): KaraokeLine => {
  const syl = line.syllables[index];
  const left = syl.text.slice(0, at);
  const right = syl.text.slice(at);
  const leftLength = visibleText(left).length;
  const total = leftLength + visibleText(right).length;
  const first =
    total === 0 ? 0 : Math.round((syl.duration * leftLength) / total);
  return {
    ...line,
    syllables: [
      ...line.syllables.slice(0, index),
      { ...syl, duration: first, text: left },
      { duration: syl.duration - first, tag: syl.tag, tags: "", text: right },
      ...line.syllables.slice(index + 1),
    ],
  };
};

/** The line as karaoke, with the raw offset where each syllable's text starts in `text`. */
const karaokeWithOffsets = (text: string, durationMs: number) => {
  if (hasKaraoke(text))
    return {
      line: parseKaraoke(text),
      starts: syllableTextStarts(text),
      converted: false,
    };
  // A plain line becomes one syllable, so only the selection's edges add splits.
  const prefix = /^(?:\{[^}]*\})*/.exec(text)?.[0] ?? "";
  const line: KaraokeLine = {
    prefix,
    syllables: [
      {
        duration: Math.max(0, Math.round(durationMs / 10)),
        tag: "k",
        tags: "",
        text: text.slice(prefix.length),
      },
    ],
  };
  return { line, starts: [prefix.length], converted: true };
};

/**
 * Gives the text between raw offsets `start` and `end` a furigana reading. The selection becomes
 * one karaoke syllable written as `main|reading`; a plain line is turned into karaoke first. An
 * empty reading removes the furigana. Returns null when the selection has no visible text.
 */
export const setFurigana = (
  text: string,
  start: number,
  end: number,
  reading: string,
  durationMs: number,
): { text: string; converted: boolean } | null => {
  const from = snapOffset(text, Math.min(start, end), true);
  const to = snapOffset(text, Math.max(start, end), false);
  if (to <= from || visibleText(text.slice(from, to)).trim() === "")
    return null;
  const { line, starts, converted } = karaokeWithOffsets(text, durationMs);
  const count = line.syllables.length;
  const locate = (offset: number, endEdge: boolean) => {
    let index = 0;
    for (let k = 0; k < count; k++)
      if (endEdge ? starts[k] < offset : starts[k] <= offset) index = k;
    const main = mainLength(line.syllables[index].text);
    return { index, at: Math.max(0, Math.min(main, offset - starts[index])) };
  };
  const a = locate(from, false);
  const b = locate(to, true);
  if (a.index > b.index || (a.index === b.index && a.at >= b.at)) return null;

  let next = line;
  // Split after the selection first, so the start index stays valid.
  if (b.at < mainLength(next.syllables[b.index].text))
    next = splitAtRaw(next, b.index, b.at);
  let first = a.index;
  let last = b.index;
  if (a.at > 0) {
    next = splitAtRaw(next, a.index, a.at);
    first += 1;
    last += 1;
  }
  next = {
    ...next,
    syllables: next.syllables.map((syl, i) =>
      i >= first && i <= last
        ? { ...syl, text: withoutFurigana(syl.text) }
        : syl,
    ),
  };
  next = joinRange(next, first, last);
  // Spaces after the selection stay with it, like every other karaoke syllable.
  const following = next.syllables[first + 1];
  const leadingSpace = following
    ? (/^\s+/.exec(following.text)?.[0] ?? "")
    : "";
  if (following && leadingSpace) {
    const moved = [...next.syllables];
    moved[first] = { ...moved[first], text: moved[first].text + leadingSpace };
    moved[first + 1] = {
      ...following,
      text: following.text.slice(leadingSpace.length),
    };
    next = { ...next, syllables: moved };
  }
  const syl = next.syllables[first];
  const trailing = /\s*$/.exec(syl.text)?.[0] ?? "";
  const clean = reading.trim().replace(/[{}|｜]/g, "");
  const syllables = [...next.syllables];
  syllables[first] = {
    ...syl,
    text:
      syl.text.slice(0, syl.text.length - trailing.length) +
      (clean ? `|${clean}` : "") +
      trailing,
  };
  return { text: serializeKaraoke({ ...next, syllables }), converted };
};

/**
 * The furigana syllable under a raw offset, as the raw range of its main text and its reading,
 * so the cursor alone is enough to edit an existing reading. Null when there is none.
 */
export const furiganaAt = (
  text: string,
  offset: number,
): { start: number; end: number; reading: string } | null => {
  if (!hasKaraoke(text)) return null;
  const line = parseKaraoke(text);
  const starts = syllableTextStarts(text);
  for (let i = 0; i < line.syllables.length; i++) {
    const sylText = line.syllables[i].text;
    const separator = furiganaSeparator(sylText);
    if (separator === -1) continue;
    if (offset >= starts[i] && offset <= starts[i] + sylText.length) {
      return {
        start: starts[i],
        end: starts[i] + separator,
        reading: visibleText(sylText.slice(separator + 1)).trim(),
      };
    }
  }
  return null;
};

/** Raw offset in ASS text for an offset in the editor, which shows each `\N` as one newline. */
export const displayToRawOffset = (
  text: string,
  displayOffset: number,
): number => {
  let raw = 0;
  for (let shown = 0; shown < displayOffset && raw < text.length; shown++)
    raw += text[raw] === "\\" && /[Nn]/.test(text[raw + 1] ?? "") ? 2 : 1;
  return raw;
};
