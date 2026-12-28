export type SubtitleItem = {
  id: string;
  layer: number;
  /** Start time in milliseconds. */
  start: number;
  /** End time in milliseconds. */
  end: number;
  style: string;
  name: string;
  marginL: number;
  marginR: number;
  marginV: number;
  effect: string;
  /** Raw ASS text, including override tags and \N line breaks. */
  text: string;
  /** True when stored as a `Comment:` line, which players do not render. */
  comment: boolean;
};

/** A style keyed by its column name from the [V4+ Styles] Format line. */
export type AssStyle = Record<string, string>;

export type AssScript = {
  /** [Script Info] key/value pairs in file order. */
  info: Record<string, string>;
  /** Column names from the [V4+ Styles] Format line, in order. */
  styleFormat: string[];
  styles: AssStyle[];
  events: SubtitleItem[];
};
