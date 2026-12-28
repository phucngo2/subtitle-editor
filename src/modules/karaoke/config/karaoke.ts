import type { KaraokeTag, SplitMode } from "@/modules/karaoke/utils/karaoke";

/** Karaoke bar and bulk karaoke options. */

export const KARAOKE_TAG_OPTIONS: { value: KaraokeTag; label: string }[] = [
  { value: "k", label: "\\k" },
  { value: "kf", label: "\\kf" },
  { value: "ko", label: "\\ko" },
];

export const KARAOKE_AUTO_SPLITS: {
  mode: SplitMode;
  label: string;
  hint: string;
}[] = [
  { mode: "words", label: "Words", hint: "One syllable per word" },
  {
    mode: "romaji",
    label: "Syllables",
    hint: "Romanized Japanese morae (ka, n, chi); other scripts per character",
  },
  {
    mode: "characters",
    label: "Characters",
    hint: "One syllable per character",
  },
];

export type KaraokeBulkMode = SplitMode | "remove";

export const KARAOKE_BULK_MODES: {
  value: KaraokeBulkMode;
  label: string;
  description: string;
}[] = [
  {
    value: "words",
    label: "Words",
    description:
      "One syllable per word, timed by word length. Languages without spaces, such as Japanese, split with the browser's word segmenter.",
  },
  {
    value: "romaji",
    label: "Syllables",
    description:
      "Romanized Japanese morae (ka, n, chi), timed equally. Other scripts split per character.",
  },
  {
    value: "characters",
    label: "Characters",
    description: "One syllable per character, timed equally.",
  },
  {
    value: "remove",
    label: "Remove",
    description:
      "Removes \\k tags and inline-fx, keeping the text and other tags.",
  },
];
