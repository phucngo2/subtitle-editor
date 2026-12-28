/** Ready-made karaoke templates. Each becomes comment lines the templater applies to karaoke lines. */
export type KaraokeEffectPreset = {
  id: string;
  label: string;
  description: string;
  /** Template class and text for each line the preset adds. */
  templates: { kind: "pre-line" | "line" | "syl" | "furi"; text: string }[];
};

export const KARAOKE_EFFECT_PRESETS: KaraokeEffectPreset[] = [
  {
    id: "lead-in",
    label: "Fade in with fill",
    description:
      "Each syllable fades in 300 ms before the line and fills with \\kf as it is sung.",
    templates: [
      {
        kind: "syl",
        text: '!retime("line",-300,200)!{\\an5\\pos($scenter,$smiddle)\\fad(300,200)\\k!$start/10+30!\\kf$kdur}',
      },
    ],
  },
  {
    id: "pop",
    label: "Pop",
    description: "Each syllable grows and shrinks back while it is sung.",
    templates: [
      {
        kind: "syl",
        text: "{\\an5\\pos($scenter,$smiddle)\\t($start,$mid,\\fscx125\\fscy125)\\t($mid,$end,\\fscx100\\fscy100)}",
      },
    ],
  },
  {
    id: "colour",
    label: "Colour change",
    description: "Each syllable turns gold while it is sung and stays gold.",
    templates: [
      {
        kind: "syl",
        text: "{\\an5\\pos($scenter,$smiddle)\\t($start,$end,\\1c&H00D7FF&)}",
      },
    ],
  },
  {
    id: "glow",
    label: "Glow",
    description:
      "A soft white glow flares around each syllable while it is sung.",
    templates: [
      {
        kind: "syl",
        text: "{\\an5\\pos($scenter,$smiddle)\\t($start,$mid,\\blur4\\bord3\\3c&HFFFFFF&)\\t($mid,$end,\\blur0\\bord2)}",
      },
    ],
  },
  {
    id: "typewriter",
    label: "Typewriter",
    description:
      "Syllables appear one by one as they are sung and stay until the line ends.",
    templates: [
      {
        kind: "syl",
        text: '!retime("abs",$lstart+$start,$lend)!{\\an5\\pos($scenter,$smiddle)\\fad(80,0)}',
      },
    ],
  },
  {
    id: "line-fade",
    label: "Fade the whole line",
    description:
      "Keeps the normal karaoke highlight and fades the line in and out.",
    templates: [{ kind: "pre-line", text: "{\\fad(200,200)}" }],
  },
  {
    id: "furigana",
    label: "Karaoke with furigana",
    description:
      "Positioned \\kf highlight for the main text and the furigana above it. Write furigana as main|furi in the karaoke text.",
    templates: [
      {
        kind: "syl",
        text: "{\\an5\\pos($scenter,$smiddle)\\k!$start/10!\\kf$kdur}",
      },
      {
        kind: "furi",
        text: "{\\an5\\pos($center,$middle)\\k!$start/10!\\kf$kdur}",
      },
    ],
  },
];
