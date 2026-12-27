/** Karaoke tags: \k, \kf, \ko, and their case variants. Each value is a duration in centiseconds. */
const KARAOKE_TAG = /\\[kK][fo]?\d+/g;

/** Splits text into override blocks and \N breaks, keeping the delimiters. */
const TOKEN_SPLIT = /(\{[^}]*\}|\\[Nn])/;

type Piece =
  | { kind: "word"; tags: string; text: string }
  | { kind: "raw"; tags: string; text: string };

/** Removes karaoke tags and any override block left empty by the removal. */
export const stripKaraoke = (text: string): string =>
  text.replace(/\{([^}]*)\}/g, (_block, body: string) => {
    const rest = body.replace(KARAOKE_TAG, "");
    return rest ? `{${rest}}` : "";
  });

/**
 * Splits the text into syllables and gives each a `\k` duration in proportion to its length, so the sweep ends
 * with the subtitle. Existing karaoke tags are replaced, and other override tags are kept.
 * Words come from the browser's word segmenter. Punctuation and spaces stay attached to the preceding syllable.
 */
export const applyKaraoke = (text: string, durationMs: number): string => {
  const syllables = splitSyllables(text);
  if (syllables.length === 0) return stripKaraoke(text);

  const totalCs = Math.max(0, Math.round(durationMs / 10));
  const weights = syllables.map((syllable) => [...syllable].length);
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  const durations = weights.map((weight) =>
    Math.floor((totalCs * weight) / totalWeight),
  );
  // Give the rounding remainder to the last syllable so the durations add up to the subtitle length.
  durations[durations.length - 1] +=
    totalCs - durations.reduce((a, b) => a + b, 0);
  return renderKaraoke(text, durations);
};

/**
 * Splits the text into `\k` syllables from timing marks. `endsMs[i]` is where syllable i ends, measured from
 * the subtitle start. Marks must not decrease. Give one mark per syllable from splitSyllables.
 */
export const applyKaraokeTimes = (
  text: string,
  endsMs: number[],
  splits: number[] = defaultSplits(text),
): string => {
  let previousCs = 0;
  const durations = endsMs.map((endMs) => {
    const cs = Math.max(previousCs, Math.round(endMs / 10));
    const duration = cs - previousCs;
    previousCs = cs;
    return duration;
  });
  return renderKaraoke(text, durations, splits);
};

/** The syllables of a subtitle's text, in order, without tags. */
export const splitSyllables = (text: string): string[] =>
  splitPieces(stripKaraoke(text))
    .filter((piece) => piece.kind === "word")
    .map((piece) => piece.text);

/**
 * Writes one `\k` tag per syllable with the given durations in centiseconds. Other tags are kept. `splits` lists
 * the unit index where each syllable starts, in order. Units before the first split get no tag.
 */
const renderKaraoke = (
  text: string,
  durationsCs: number[],
  splits: number[] = defaultSplits(text),
): string => {
  const starts = new Set(splits);
  let unit = 0;
  let syllable = 0;
  let out = "";
  for (const piece of splitPieces(stripKaraoke(text))) {
    out += piece.tags;
    for (const value of pieceUnits(piece)) {
      if (starts.has(unit)) {
        out += `{\\k${durationsCs[syllable] ?? 0}}`;
        syllable += 1;
      }
      out += value;
      unit += 1;
    }
  }
  return out;
};

/** The subtitle's plain text as units. Each unit is a character, or a whole `\N` break. Splits fall between units. */
const pieceUnits = (piece: Piece): string[] =>
  piece.kind === "raw" && /^\\[Nn]$/.test(piece.text)
    ? [piece.text]
    : [...graphemes.segment(piece.text)].map((item) => item.segment);

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

export const karaokeUnits = (text: string): string[] =>
  splitPieces(stripKaraoke(text)).flatMap(pieceUnits);

/** Unit index where each syllable starts, using the word segmentation. */
export const defaultSplits = (text: string): number[] => {
  const splits: number[] = [];
  let unit = 0;
  for (const piece of splitPieces(stripKaraoke(text))) {
    if (piece.kind === "word") splits.push(unit);
    unit += pieceUnits(piece).length;
  }
  return splits;
};

/** The text of each syllable, given the unit index where each one starts. */
export const syllablesFromSplits = (
  units: string[],
  splits: number[],
): string[] =>
  splits.map((start, index) =>
    units
      .slice(start, splits[index + 1] ?? units.length)
      .join("")
      .trim(),
  );

/** Timing progress for one subtitle while the user marks its syllables with playback. */
export type KaraokeTiming = {
  id: string;
  /** Subtitle start and duration in ms. Marks are relative to the start. */
  start: number;
  duration: number;
  /** The subtitle text when the session started. Apply is refused if the text changed. */
  text: string;
  /** Plain text units (characters) of the subtitle. */
  units: string[];
  /** Unit index where each syllable starts. Join and Split edit these before any mark is made. */
  splits: number[];
  syllables: string[];
  /** End of each marked syllable in ms from the start. Length is the number of marked syllables. */
  ends: number[];
};

export const startKaraokeTiming = (event: {
  id: string;
  start: number;
  end: number;
  text: string;
}): KaraokeTiming => {
  const units = karaokeUnits(event.text);
  const splits = defaultSplits(event.text);
  return {
    id: event.id,
    start: event.start,
    duration: event.end - event.start,
    text: event.text,
    units,
    splits,
    syllables: syllablesFromSplits(units, splits),
    ends: [],
  };
};

const withSplits = (
  timing: KaraokeTiming,
  splits: number[],
): KaraokeTiming => ({
  ...timing,
  splits,
  syllables: syllablesFromSplits(timing.units, splits),
});

/** Adds a syllable split before the unit, as Aegisub's Split does. Splits are fixed once timing has started. */
export const splitKaraokeAt = (
  timing: KaraokeTiming,
  unit: number,
): KaraokeTiming => {
  if (timing.ends.length > 0) return timing;
  if (unit <= 0 || unit >= timing.units.length) return timing;
  if (timing.splits.includes(unit)) return timing;
  const next = [...timing.splits, unit].sort((a, b) => a - b);
  const syllables = syllablesFromSplits(timing.units, next);
  // A split that leaves only spaces in a syllable would time nothing, so it is refused.
  if (syllables.some((syllable) => syllable === "")) return timing;
  return withSplits(timing, next);
};

/** Removes the split before the unit, as Aegisub's Join does. */
export const joinKaraokeAt = (
  timing: KaraokeTiming,
  unit: number,
): KaraokeTiming => {
  if (timing.ends.length > 0 || !timing.splits.includes(unit)) return timing;
  return withSplits(
    timing,
    timing.splits.filter((start) => start !== unit),
  );
};

/** Records the end of the next syllable at `relativeMs`, clamped between the previous mark and the subtitle end. */
export const markKaraokeSyllable = (
  timing: KaraokeTiming,
  relativeMs: number,
): KaraokeTiming => {
  if (timing.ends.length >= timing.syllables.length) return timing;
  const previous = timing.ends[timing.ends.length - 1] ?? 0;
  const end = Math.min(
    timing.duration,
    Math.max(previous, Math.round(relativeMs)),
  );
  return { ...timing, ends: [...timing.ends, end] };
};

/** Scripts written without spaces between words. Each character in them is its own syllable. */
const UNSPACED_SCRIPT =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;

/**
 * Splits a word into syllables. Each character of an unspaced script stands alone, while runs of other
 * letters stay together. Combining marks stay with their base character.
 */
const splitWord = (word: string): string[] => {
  const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  const out: string[] = [];
  let run = "";
  for (const { segment } of graphemes.segment(word)) {
    if (UNSPACED_SCRIPT.test(segment)) {
      if (run) out.push(run);
      run = "";
      out.push(segment);
    } else {
      run += segment;
    }
  }
  if (run) out.push(run);
  return out;
};

/** Breaks the text into syllables (word pieces) and literal pieces such as spaces, punctuation, and \N. */
const splitPieces = (text: string): Piece[] => {
  const segmenter = new Intl.Segmenter(undefined, { granularity: "word" });
  const pieces: Piece[] = [];
  let pendingTags = "";
  const push = (kind: Piece["kind"], value: string) => {
    pieces.push({ kind, tags: pendingTags, text: value });
    pendingTags = "";
  };

  for (const part of text.split(TOKEN_SPLIT)) {
    if (!part) continue;
    if (part.startsWith("{")) {
      pendingTags += part;
      continue;
    }
    if (/^\\[Nn]$/.test(part)) {
      push("raw", part);
      continue;
    }
    for (const segment of segmenter.segment(part)) {
      if (segment.isWordLike) {
        for (const syllable of splitWord(segment.segment)) {
          push("word", syllable);
        }
      } else {
        push("raw", segment.segment);
      }
    }
  }
  if (pendingTags) pieces.push({ kind: "raw", tags: pendingTags, text: "" });
  return pieces;
};
