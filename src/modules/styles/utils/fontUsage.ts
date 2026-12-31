import {
  listOverrideTags,
  overrideTagName,
} from "@/modules/ass/utils/overrideTags";
import type { AssScript, AssStyle } from "@/modules/ass/utils/types";

type FontRequest = { font: string; bold: boolean; italic: boolean };

export type FontUsage = FontRequest & {
  /** Code points shown in this font. */
  chars: Set<number>;
  drawing: boolean;
  /** Styles that request this font, bold and italic combination. */
  styles: string[];
  /** 1-based numbers of lines that select it through override tags. */
  lines: number[];
};

const isOn = (value: string | undefined) => !!value && value !== "0";

const styleRequest = (style: AssStyle): FontRequest => ({
  font: (style.Fontname ?? "").trim(),
  bold: isOn(style.Bold),
  italic: isOn(style.Italic),
});

/** `\b` takes 0, 1 or a font weight. */
const boldTag = (value: string, fallback: boolean) => {
  const weight = Number(value);
  if (value === "" || Number.isNaN(weight)) return fallback;
  return weight === 1 || weight >= 600;
};

/**
 * What each dialogue line renders: the fonts and characters used, following Aegisub's Fonts
 * Collector. Comment lines are skipped.
 */
export const collectFontUsage = (script: AssScript) => {
  const usages = new Map<string, FontUsage>();
  const missingStyles: { style: string; line: number }[] = [];
  const usageOf = ({ font, bold, italic }: FontRequest) => {
    const key = JSON.stringify([
      font.replace(/^@/, "").toLowerCase(),
      bold,
      italic,
    ]);
    let usage = usages.get(key);
    if (!usage) {
      usage = {
        font: font.replace(/^@/, ""),
        bold,
        italic,
        chars: new Set(),
        drawing: false,
        styles: [],
        lines: [],
      };
      usages.set(key, usage);
    }
    return usage;
  };
  const styles = new Map(script.styles.map((style) => [style.Name, style]));
  for (const style of script.styles)
    usageOf(styleRequest(style)).styles.push(style.Name);

  script.events.forEach((event, index) => {
    if (event.comment) return;
    const lineStyle = styles.get(event.style);
    if (!lineStyle) {
      missingStyles.push({ style: event.style, line: index + 1 });
      return;
    }
    let reset = styleRequest(lineStyle);
    let current = reset;
    let overridden = false;
    let drawing = false;
    // Splitting on a capturing group alternates plain text (even) with override blocks (odd).
    event.text.split(/(\{[^}]*\})/).forEach((part, position) => {
      if (position % 2 === 1) {
        for (const tag of listOverrideTags(part)) {
          const name = overrideTagName(tag);
          const value = tag.slice(name.length + 1).trim();
          if (name === "r") {
            reset = styleRequest(styles.get(value) ?? lineStyle);
            current = reset;
            overridden = false;
          } else if (name === "p") drawing = Number(value) > 0;
          else if (name === "b") {
            current = { ...current, bold: boldTag(value, reset.bold) };
            overridden = true;
          } else if (name === "i") {
            const italic = value === "" ? reset.italic : value !== "0";
            current = { ...current, italic };
            overridden = true;
          } else if (name === "fn") {
            const font = value === "" || value === "0" ? reset.font : value;
            current = { ...current, font };
            overridden = true;
          }
        }
        return;
      }
      if (!part) return;
      const usage = usageOf(current);
      if (drawing) {
        usage.drawing = true;
        return;
      }
      if (overridden && usage.lines[usage.lines.length - 1] !== index + 1)
        usage.lines.push(index + 1);
      for (const char of part.replace(/\\[Nn]/g, "").replace(/\\h/g, "\u00a0"))
        usage.chars.add(char.codePointAt(0) as number);
    });
  });
  return { usages: [...usages.values()], missingStyles };
};
