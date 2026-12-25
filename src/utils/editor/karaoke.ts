/** Karaoke timing tags, as in Aegisub: \k fills at once, \kf sweeps, \ko sweeps the outline. */
export const KARAOKE_TAGS = ["k", "kf", "ko"] as const;
export type KaraokeTag = (typeof KARAOKE_TAGS)[number];

/** A word and the separators or override tags that come before it. */
export type KaraokeSyllable = { lead: string; word: string };

export type KaraokeSplit = {
  syllables: KaraokeSyllable[];
  /** Separators or tags after the last word, kept as they were. */
  trailing: string;
};

const KARAOKE_TAG_PATTERN = /\\k[fo]?\d+/g;

/** Removes existing karaoke tags and drops override blocks that become empty. */
export const stripKaraokeTags = (text: string): string =>
  text.replace(/\{([^}]*)\}/g, (_, inner: string) => {
    const rest = inner.replace(KARAOKE_TAG_PATTERN, "");
    return rest ? `{${rest}}` : "";
  });

/**
 * Splits ASS text into syllables. Each word is one syllable, separated by spaces or \N.
 * Override blocks stay with the word they belong to, so `{\b1}` in front of a word goes into that word's lead.
 */
export const splitKaraokeSyllables = (text: string): KaraokeSplit => {
  const plain = stripKaraokeTags(text);
  const syllables: KaraokeSyllable[] = [];
  let lead = "";
  let word = "";
  let i = 0;

  while (i < plain.length) {
    const ch = plain[i];
    if (ch === "{") {
      const close = plain.indexOf("}", i);
      const block = close === -1 ? plain.slice(i) : plain.slice(i, close + 1);
      if (word) word += block;
      else lead += block;
      i += block.length;
      continue;
    }
    const isLineBreak = ch === "\\" && /[Nn]/.test(plain[i + 1] ?? "");
    if (isLineBreak || /\s/.test(ch)) {
      const separator = isLineBreak ? plain.slice(i, i + 2) : ch;
      if (word) {
        syllables.push({ lead, word });
        lead = "";
        word = "";
      }
      lead += separator;
      i += separator.length;
      continue;
    }
    word += ch;
    i += 1;
  }

  if (!word) return { syllables, trailing: lead };
  syllables.push({ lead, word });
  return { syllables, trailing: "" };
};

/** Centiseconds, the unit of karaoke tags. */
const toCentiseconds = (ms: number): number => Math.max(0, Math.round(ms / 10));

/**
 * Durations of each syllable from the line start and the time of each mark.
 * Mark `i` ends syllable `i`, and the next syllable starts there.
 */
export const syllableDurationsMs = (
  lineStartMs: number,
  marks: readonly number[],
): number[] =>
  marks.map((mark, i) => mark - (i === 0 ? lineStartMs : marks[i - 1]));

/** Rebuilds ASS text with one karaoke tag per syllable, like Aegisub's karaoke mode. */
export const buildKaraokeText = (
  split: KaraokeSplit,
  durationsMs: readonly number[],
  tag: KaraokeTag,
): string =>
  split.syllables
    .map(
      (syllable, i) =>
        `${syllable.lead}{\\${tag}${toCentiseconds(durationsMs[i] ?? 0)}}${syllable.word}`,
    )
    .join("") + split.trailing;
