import type { AssScript } from "@/modules/ass/utils/types";

export type ScriptFont = {
  name: string;
  /** Styles whose Fontname is this font. */
  styles: string[];
  /** Lines that use the font through their style or an inline \fn tag. */
  lineIds: string[];
};

/** ASS prefixes vertical fonts with "@"; the family is the same. */
const normalizeFontName = (name: string) => name.trim().replace(/^@/, "");

/**
 * Every font the script uses, from style Fontname fields and inline \fn tags, sorted by name.
 * Names are matched ignoring case, since font lookup ignores it too.
 */
export const collectScriptFonts = (script: AssScript): ScriptFont[] => {
  const fonts = new Map<string, ScriptFont>();
  const entry = (raw: string) => {
    const name = normalizeFontName(raw);
    if (!name) return null;
    const key = name.toLowerCase();
    let font = fonts.get(key);
    if (!font) {
      font = { name, styles: [], lineIds: [] };
      fonts.set(key, font);
    }
    return font;
  };
  const styleFont = new Map<string, ScriptFont>();
  for (const style of script.styles) {
    const font = entry(style.Fontname ?? "");
    if (!font) continue;
    font.styles.push(style.Name);
    styleFont.set(style.Name, font);
  }
  for (const event of script.events) {
    const used = new Set<ScriptFont>();
    const font = styleFont.get(event.style);
    if (font) used.add(font);
    for (const [, name] of event.text.matchAll(/\\fn([^\\}]*)/g)) {
      const inline = entry(name);
      if (inline) used.add(inline);
    }
    for (const item of used) item.lineIds.push(event.id);
  }
  return [...fonts.values()].sort((a, b) => a.name.localeCompare(b.name));
};

const BASE_FAMILIES = ["monospace", "sans-serif", "serif"];
const SAMPLE_TEXT = "mmmmmmmmmmlli1WQ@#ÀÉ";

/**
 * Returns a check that tells whether a font is installed, by measuring sample text against each
 * generic family: an installed font changes the width for at least one of them. The check
 * returns null when the browser cannot measure text.
 */
export const createFontDetector = (
  context: Pick<
    CanvasRenderingContext2D,
    "font" | "measureText"
  > | null = typeof document === "undefined"
    ? null
    : document.createElement("canvas").getContext("2d"),
) => {
  return (name: string): boolean | null => {
    if (!context) return null;
    const family = `"${name.replace(/["\\]/g, "\\$&")}"`;
    return BASE_FAMILIES.some((base) => {
      context.font = `72px ${base}`;
      const baseWidth = context.measureText(SAMPLE_TEXT).width;
      context.font = `72px ${family}, ${base}`;
      return context.measureText(SAMPLE_TEXT).width !== baseWidth;
    });
  };
};

/**
 * Measures text in an ASS style with a canvas, for karaoke template layout. The height is the font
 * size, which is how ASS sizes lines. Without canvas support, each character counts as half the
 * font size wide.
 */
export const createCanvasTextMeasure = (
  context: Pick<
    CanvasRenderingContext2D,
    "font" | "measureText"
  > | null = typeof document === "undefined"
    ? null
    : document.createElement("canvas").getContext("2d"),
) => {
  return (text: string, style: Record<string, string>) => {
    const size = Number(style.Fontsize) || 20;
    if (!context)
      return { width: (Array.from(text).length * size) / 2, height: size };
    const italic = style.Italic && style.Italic !== "0" ? "italic " : "";
    const bold = style.Bold && style.Bold !== "0" ? "bold " : "";
    const family = `"${(style.Fontname ?? "Arial").replace(/^@/, "").replace(/["\\]/g, "\\$&")}"`;
    context.font = `${italic}${bold}${size}px ${family}, sans-serif`;
    return { width: context.measureText(text).width, height: size };
  };
};
