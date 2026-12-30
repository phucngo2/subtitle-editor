import { DEFAULT_THEME } from "@mantine/core";

/** Token kinds the ASS highlighter produces. */
export type SyntaxToken =
  | "text"
  | "comment"
  | "drawingCommand"
  | "drawingX"
  | "drawingY"
  | "brace"
  | "slash"
  | "tag"
  | "param"
  | "error"
  | "linebreak"
  | "karaokeTemplate"
  | "karaokeVariable";

/** Color settings: the token kinds plus the editor and error backgrounds. */
export type SyntaxCategoryKey = SyntaxToken | "background" | "errorBackground";

/** Mantine palette names. "default" keeps the theme's own color. */
export const MANTINE_COLOR_NAMES = Object.keys(DEFAULT_THEME.colors);

export type SyntaxColor = "default" | (typeof MANTINE_COLOR_NAMES)[number];

/**
 * Categories in the order Aegisub lists them under Syntax Highlighting. Defaults follow Aegisub's colors, mapped
 * to the closest Mantine palette color.
 */
export const SYNTAX_CATEGORIES: {
  key: SyntaxCategoryKey;
  label: string;
  defaultColor: SyntaxColor;
}[] = [
  { key: "background", label: "Background", defaultColor: "default" },
  { key: "text", label: "Normal", defaultColor: "default" },
  { key: "comment", label: "Comments", defaultColor: "default" },
  { key: "drawingCommand", label: "Drawing commands", defaultColor: "default" },
  { key: "drawingX", label: "Drawing X coordinates", defaultColor: "red" },
  { key: "drawingY", label: "Drawing Y coordinates", defaultColor: "green" },
  { key: "brace", label: "Brackets", defaultColor: "blue" },
  { key: "slash", label: "Slashes and parentheses", defaultColor: "pink" },
  { key: "tag", label: "Tags", defaultColor: "gray" },
  { key: "param", label: "Parameters", defaultColor: "green" },
  { key: "error", label: "Error", defaultColor: "red" },
  { key: "errorBackground", label: "Error background", defaultColor: "red" },
  { key: "linebreak", label: "Line break", defaultColor: "cyan" },
  {
    key: "karaokeTemplate",
    label: "Karaoke templates",
    defaultColor: "violet",
  },
  {
    key: "karaokeVariable",
    label: "Karaoke variables",
    defaultColor: "violet",
  },
];
