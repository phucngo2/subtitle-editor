import { createSubtitleItem } from "@/modules/ass/utils/ass";
import type {
  AssScript,
  AssStyle,
  SubtitleItem,
} from "@/modules/ass/utils/types";
import {
  hasKaraoke,
  karaskelSyllables,
  parseKaraoke,
  visibleText,
  type FuriganaSyllable,
  type KaraskelSyllable,
} from "@/modules/karaoke/utils/karaoke";

/**
 * A Lua-free subset of Aegisub's Karaoke Templater. Comment lines whose Effect starts with
 * `template` are applied to karaoke lines, producing lines with Effect `fx`. Template text may use
 * `$variables` and `!expressions!` with arithmetic, maths functions, `retime()` and `relayer()`.
 */

export type TemplateClass = "pre-line" | "line" | "syl" | "furi";

export type Template = {
  source: SubtitleItem;
  kind: TemplateClass;
  /** Only syllables with this inline-fx (`\-name`) are used. */
  fx: string | null;
  noblank: boolean;
  /** Applies to every style instead of only the template's own. */
  all: boolean;
  /** Keeps the syllable's own override tags after the template text. */
  keeptags: boolean;
  loop: number;
};

/** Measures text drawn in a style, in script pixels before ScaleX/ScaleY and spacing. */
export type TextMeasure = (
  text: string,
  style: AssStyle,
) => { width: number; height: number };

export const GENERATED_EFFECT = "fx";
export const KARAOKE_EFFECT = "karaoke";
const CLASSES: TemplateClass[] = ["pre-line", "line", "syl", "furi"];

/** Reads a template line's Effect field. Returns null for lines that are not templates. */
export const parseTemplate = (
  item: SubtitleItem,
): Template | { error: string } | null => {
  const tokens = item.effect.trim().split(/\s+/);
  if (tokens[0]?.toLowerCase() !== "template") return null;
  const kind = tokens[1]?.toLowerCase() as TemplateClass | undefined;
  if (!kind || !CLASSES.includes(kind))
    return {
      error: `Unknown template class "${tokens[1] ?? ""}". Use pre-line, line, syl or furi.`,
    };
  const template: Template = {
    source: item,
    kind,
    fx: null,
    noblank: false,
    all: false,
    keeptags: false,
    loop: 1,
  };
  for (let i = 2; i < tokens.length; i++) {
    const token = tokens[i].toLowerCase();
    if (token === "noblank") template.noblank = true;
    else if (token === "all") template.all = true;
    else if (token === "keeptags") template.keeptags = true;
    else if (token === "fx" && tokens[i + 1]) template.fx = tokens[++i];
    else if (token === "loop" && Number(tokens[i + 1]) >= 1)
      template.loop = Math.min(100, Math.floor(Number(tokens[++i])));
    else return { error: `Unknown template modifier "${tokens[i]}".` };
  }
  return template;
};

// ---- Expressions -------------------------------------------------------------------------------

type Value = number | string | undefined;

type Token =
  | { type: "number"; value: number }
  | { type: "string"; value: string }
  | { type: "name"; value: string }
  | { type: "op"; value: string };

const tokenize = (source: string): Token[] => {
  const tokens: Token[] = [];
  const pattern =
    /\s*(?:(\d+(?:\.\d+)?|\.\d+)|"([^"]*)"|'([^']*)'|([A-Za-z_][\w.]*)|(\*\*|[-+*/%^(),]))/y;
  let index = 0;
  while (index < source.length) {
    if (/^\s*$/.test(source.slice(index))) break;
    pattern.lastIndex = index;
    const match = pattern.exec(source);
    if (!match) throw new Error(`Unexpected "${source.slice(index).trim()}"`);
    index = pattern.lastIndex;
    const [, number, dq, sq, name, op] = match;
    if (number !== undefined)
      tokens.push({ type: "number", value: Number(number) });
    else if (dq !== undefined || sq !== undefined)
      tokens.push({ type: "string", value: dq ?? sq ?? "" });
    else if (name !== undefined) tokens.push({ type: "name", value: name });
    else tokens.push({ type: "op", value: op === "**" ? "^" : op });
  }
  return tokens;
};

type Scope = {
  vars: Record<string, number | string>;
  functions: Record<string, (...args: Value[]) => Value>;
};

const asNumber = (value: Value): number => {
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(number))
    throw new Error(`"${String(value)}" is not a number`);
  return number;
};

/** Evaluates arithmetic with a recursive-descent parser, so template text can never run code. */
export const evaluateExpression = (source: string, scope: Scope): Value => {
  const tokens = tokenize(source);
  let pos = 0;
  const peek = () => tokens[pos];
  const isOp = (value: string) =>
    peek()?.type === "op" && peek()?.value === value;
  const expect = (value: string) => {
    if (!isOp(value)) throw new Error(`Expected "${value}"`);
    pos += 1;
  };

  const primary = (): Value => {
    const token = tokens[pos++];
    if (!token) throw new Error("Unexpected end of expression");
    if (token.type === "number" || token.type === "string") return token.value;
    if (token.type === "op" && token.value === "(") {
      const value = additive();
      expect(")");
      return value;
    }
    if (token.type === "name") {
      const name = token.value.toLowerCase();
      if (isOp("(")) {
        pos += 1;
        const args: Value[] = [];
        if (!isOp(")")) {
          args.push(additive());
          while (isOp(",")) {
            pos += 1;
            args.push(additive());
          }
        }
        expect(")");
        const fn = scope.functions[name];
        if (!fn) throw new Error(`Unknown function "${token.value}"`);
        return fn(...args);
      }
      if (name in scope.vars) return scope.vars[name];
      throw new Error(`Unknown variable "${token.value}"`);
    }
    throw new Error(`Unexpected "${token.value}"`);
  };
  const power = (): Value => {
    const base = primary();
    if (isOp("^")) {
      pos += 1;
      return asNumber(base) ** asNumber(unary());
    }
    return base;
  };
  const unary = (): Value => {
    if (isOp("-")) {
      pos += 1;
      return -asNumber(unary());
    }
    if (isOp("+")) {
      pos += 1;
      return asNumber(unary());
    }
    return power();
  };
  const term = (): Value => {
    let value = unary();
    while (isOp("*") || isOp("/") || isOp("%")) {
      const op = tokens[pos++].value;
      const right = asNumber(unary());
      const left = asNumber(value);
      value =
        op === "*" ? left * right : op === "/" ? left / right : left % right;
    }
    return value;
  };
  const additive = (): Value => {
    let value = term();
    while (isOp("+") || isOp("-")) {
      const op = tokens[pos++].value;
      const right = term();
      // "+" joins text when either side is text, so expressions can build tag strings.
      if (
        op === "+" &&
        (typeof value === "string" || typeof right === "string")
      ) {
        value = `${formatValue(value)}${formatValue(right)}`;
      } else {
        value =
          op === "+"
            ? asNumber(value) + asNumber(right)
            : asNumber(value) - asNumber(right);
      }
    }
    return value;
  };

  if (tokens.length === 0) return "";
  const value = additive();
  if (pos < tokens.length)
    throw new Error(`Unexpected "${String(tokens[pos].value)}"`);
  return value;
};

/** Numbers are written with at most three decimals, so positions stay readable in the output. */
const formatValue = (value: Value): string =>
  value === undefined
    ? ""
    : typeof value === "number"
      ? String(Math.round(value * 1000) / 1000)
      : value;

// ---- Layout ------------------------------------------------------------------------------------

type Box = {
  left: number;
  center: number;
  right: number;
  width: number;
  top: number;
  middle: number;
  bottom: number;
  height: number;
  x: number;
  y: number;
};

const num = (value: string | undefined, fallback: number) => {
  const number = Number(value);
  return Number.isFinite(number) && value !== "" && value !== undefined
    ? number
    : fallback;
};

/** Text width and height in a style, with ScaleX/ScaleY and letter spacing applied like libass. */
const extents = (measure: TextMeasure, text: string, style: AssStyle) => {
  const size = measure(text, style);
  const chars = Array.from(text).length;
  return {
    width:
      size.width * (num(style.ScaleX, 100) / 100) +
      num(style.Spacing, 0) * chars,
    height:
      (size.height || num(style.Fontsize, 20)) * (num(style.ScaleY, 100) / 100),
  };
};

const alignmentOf = (style: AssStyle, text: string) => {
  // An \an tag in the line wins over the style's alignment.
  const an = /\\an([1-9])/.exec(text)?.[1];
  const value = an ? Number(an) : num(style.Alignment, 2);
  return {
    horizontal: (value - 1) % 3, // 0 left, 1 centre, 2 right
    vertical: value <= 3 ? 2 : value <= 6 ? 1 : 0, // 0 top, 1 middle, 2 bottom
  };
};

const boxFrom = (
  left: number,
  width: number,
  top: number,
  height: number,
  align: { horizontal: number; vertical: number },
): Box => {
  const center = left + width / 2;
  const right = left + width;
  const middle = top + height / 2;
  const bottom = top + height;
  return {
    left,
    center,
    right,
    width,
    top,
    middle,
    bottom,
    height,
    x: [left, center, right][align.horizontal],
    y: [top, middle, bottom][align.vertical],
  };
};

type LayoutSyllable = KaraskelSyllable & { box: Box; blank: boolean };
type LayoutFurigana = FuriganaSyllable & { box: Box; inlineFx: string };

type LineLayout = {
  box: Box;
  margins: { l: number; r: number; v: number };
  syllables: LayoutSyllable[];
  furigana: LayoutFurigana[];
};

/** Positions the line and each syllable like karaskel, including furigana groups above the line. */
const layoutLine = (
  item: SubtitleItem,
  style: AssStyle,
  furiStyle: AssStyle,
  info: Record<string, string>,
  measure: TextMeasure,
): LineLayout => {
  const resX = num(info.PlayResX, 384);
  const resY = num(info.PlayResY, 288);
  const margins = {
    l: item.marginL || num(style.MarginL, 0),
    r: item.marginR || num(style.MarginR, 0),
    v: item.marginV || num(style.MarginV, 0),
  };
  const align = alignmentOf(style, item.text);
  const parsed = parseKaraoke(item.text);
  // A line without karaoke counts as one syllable spanning the whole line, like karaskel.
  const { syllables, furigana } =
    parsed.syllables.length > 0
      ? karaskelSyllables(parsed)
      : {
          syllables: [
            {
              index: 0,
              text: visibleText(item.text),
              tags: "",
              start: 0,
              end: item.end - item.start,
              kdur: Math.round((item.end - item.start) / 10),
              tag: "k" as const,
              inlineFx: "",
              highlights: [{ start: 0, end: item.end - item.start }],
            },
          ],
          furigana: [],
        };
  const prefix = parsed.syllables.length > 0 ? visibleText(parsed.prefix) : "";
  const fullText = prefix + syllables.map((syl) => syl.text).join("");
  const size = extents(measure, fullText, style);
  const left =
    align.horizontal === 0
      ? margins.l
      : align.horizontal === 2
        ? resX - margins.r - size.width
        : margins.l + (resX - margins.l - margins.r - size.width) / 2;
  const top =
    align.vertical === 0
      ? margins.v
      : align.vertical === 2
        ? resY - margins.v - size.height
        : (resY - size.height) / 2;
  const box = boxFrom(left, size.width, top, size.height, align);

  let before = prefix;
  const laidOut: LayoutSyllable[] = syllables.map((syl) => {
    const leading = /^\s*/.exec(syl.text)?.[0] ?? "";
    const trimmed = syl.text.trim();
    const sylLeft = left + extents(measure, before + leading, style).width;
    const width = extents(measure, trimmed, style).width;
    before += syl.text;
    return {
      ...syl,
      blank: trimmed === "",
      box: boxFrom(sylLeft, width, top, size.height, align),
    };
  });

  // Furigana groups centre over their main syllables, or start at their left edge when wider.
  const furiHeight = extents(measure, "あ", furiStyle).height;
  const furiTop = top - furiHeight;
  const laidFuri: LayoutFurigana[] = [];
  let group: FuriganaSyllable[] = [];
  const flush = () => {
    if (group.length === 0) return;
    const owners = group.map((furi) => laidOut[furi.syllable].box);
    const mainLeft = Math.min(...owners.map((owner) => owner.left));
    const mainRight = Math.max(...owners.map((owner) => owner.right));
    const widths = group.map(
      (furi) => extents(measure, furi.text, furiStyle).width,
    );
    const total = widths.reduce((sum, width) => sum + width, 0);
    const mainWidth = mainRight - mainLeft;
    let at =
      total <= mainWidth || group[0].groupBreak === "<"
        ? mainLeft + (mainWidth - total) / 2
        : mainLeft;
    group.forEach((furi, i) => {
      laidFuri.push({
        ...furi,
        inlineFx: laidOut[furi.syllable].inlineFx,
        box: boxFrom(at, widths[i], furiTop, furiHeight, align),
      });
      at += widths[i];
    });
    group = [];
  };
  for (const furi of furigana) {
    const previous = group[group.length - 1];
    if (
      previous &&
      (furi.groupBreak !== "" || furi.syllable > previous.syllable + 1)
    )
      flush();
    group.push(furi);
  }
  flush();

  return { box, margins, syllables: laidOut, furigana: laidFuri };
};

/** Half-size copy of a style, used for furigana when the script has no `<Style>-furigana`. */
export const furiganaStyleFor = (style: AssStyle): AssStyle => ({
  ...style,
  Name: `${style.Name}-furigana`,
  Fontsize: String(num(style.Fontsize, 20) / 2),
  Outline: String(num(style.Outline, 0) / 2),
  Shadow: String(num(style.Shadow, 0) / 2),
});

// ---- Generation --------------------------------------------------------------------------------

export type TemplaterResult = {
  script: AssScript;
  karaokeLines: number;
  generated: number;
  templates: number;
  warnings: string[];
};

/** Removes generated `fx` lines and turns karaoke lines back on, undoing a previous apply. */
export const removeGeneratedLines = (script: AssScript): AssScript => ({
  ...script,
  events: script.events
    .filter((event) => event.effect.trim().toLowerCase() !== GENERATED_EFFECT)
    .map((event) =>
      event.comment && event.effect.trim().toLowerCase() === KARAOKE_EFFECT
        ? { ...event, comment: false }
        : event,
    ),
});

const boxVars = (prefix: string, box: Box) => ({
  [`${prefix}left`]: box.left,
  [`${prefix}center`]: box.center,
  [`${prefix}right`]: box.right,
  [`${prefix}width`]: box.width,
  [`${prefix}top`]: box.top,
  [`${prefix}middle`]: box.middle,
  [`${prefix}bottom`]: box.bottom,
  [`${prefix}height`]: box.height,
  [`${prefix}x`]: box.x,
  [`${prefix}y`]: box.y,
});

type Rendered = { text: string; start: number; end: number; layer: number };

/** Variables for one syllable or furigana syllable; the short names now refer to it. */
const sylVars = (
  lineVars: Record<string, number | string>,
  syl: { start: number; end: number; kdur: number; box: Box },
  index: number,
): Record<string, number | string> => ({
  ...lineVars,
  ...boxVars("s", syl.box),
  ...boxVars("", syl.box),
  sstart: syl.start,
  send: syl.end,
  smid: syl.start + (syl.end - syl.start) / 2,
  sdur: syl.end - syl.start,
  skdur: syl.kdur,
  si: index + 1,
  start: syl.start,
  end: syl.end,
  mid: syl.start + (syl.end - syl.start) / 2,
  dur: syl.end - syl.start,
  kdur: syl.kdur,
  i: index + 1,
});

/**
 * Fills a template's text: `$name` variables first, then `!expression!` blocks. `retime()` and
 * `relayer()` change the output line's timing and layer. Throws when an expression is invalid.
 */
const renderTemplate = (
  source: SubtitleItem,
  line: SubtitleItem,
  vars: Record<string, number | string>,
  timing: { start: number; end: number } | null,
): Rendered => {
  const result: Rendered = {
    text: "",
    start: line.start,
    end: line.end,
    layer: source.layer,
  };
  const sylStart = line.start + (timing?.start ?? 0);
  const sylEnd = line.start + (timing?.end ?? line.end - line.start);
  const ranges: Record<string, [number, number]> = {
    syl: [sylStart, sylEnd],
    presyl: [sylStart, sylStart],
    postsyl: [sylEnd, sylEnd],
    line: [line.start, line.end],
    preline: [line.start, line.start],
    postline: [line.end, line.end],
    start2syl: [line.start, sylStart],
    syl2end: [sylEnd, line.end],
    abs: [0, 0],
    set: [0, 0],
  };
  const scope: Scope = {
    vars: { ...vars, pi: Math.PI },
    functions: {
      floor: (v) => Math.floor(asNumber(v)),
      ceil: (v) => Math.ceil(asNumber(v)),
      round: (v, places) => {
        const factor = 10 ** (places === undefined ? 0 : asNumber(places));
        return Math.round(asNumber(v) * factor) / factor;
      },
      abs: (v) => Math.abs(asNumber(v)),
      sqrt: (v) => Math.sqrt(asNumber(v)),
      sin: (v) => Math.sin(asNumber(v)),
      cos: (v) => Math.cos(asNumber(v)),
      min: (...args) => Math.min(...args.map(asNumber)),
      max: (...args) => Math.max(...args.map(asNumber)),
      random: (a, b) => {
        const low = Math.ceil(asNumber(a));
        const high = Math.floor(asNumber(b));
        return low + Math.floor(Math.random() * (high - low + 1));
      },
      relayer: (value) => {
        result.layer = asNumber(value);
        return undefined;
      },
      retime: (mode, a = 0, b = 0) => {
        const range = ranges[String(mode).toLowerCase()];
        if (!range) throw new Error(`Unknown retime mode "${String(mode)}"`);
        result.start = range[0] + asNumber(a);
        result.end = range[1] + asNumber(b);
        return undefined;
      },
    },
  };
  result.text = source.text
    .replace(/\$([a-z_]+)/gi, (whole, name: string) => {
      const value = scope.vars[name.toLowerCase()];
      return value === undefined ? whole : formatValue(value);
    })
    .replace(/!([^!]*)!/g, (_, expression: string) =>
      formatValue(evaluateExpression(expression, scope)),
    );
  return result;
};

/**
 * Applies every template in the script to its karaoke lines. Karaoke lines are dialogue lines with
 * an empty or `karaoke` Effect whose style has a template; they are commented out afterwards, and
 * the generated lines follow each one with Effect `fx`. Applying again replaces earlier output.
 */
export const applyTemplates = (
  input: AssScript,
  measure: TextMeasure,
): TemplaterResult => {
  const script = removeGeneratedLines(input);
  const warnings: string[] = [];
  const templates: Template[] = [];
  for (const event of script.events) {
    if (!event.comment) continue;
    const effect = event.effect.trim().toLowerCase();
    if (effect.startsWith("code")) {
      warnings.push("Code lines need Lua and are skipped.");
      continue;
    }
    const parsed = parseTemplate(event);
    if (!parsed) continue;
    if ("error" in parsed) warnings.push(parsed.error);
    else templates.push(parsed);
  }

  const styles = [...script.styles];
  const styleByName = new Map(styles.map((style) => [style.Name, style]));
  const furiStyleOf = (style: AssStyle) => {
    const name = `${style.Name}-furigana`;
    let furi = styleByName.get(name);
    if (!furi) {
      furi = furiganaStyleFor(style);
      styleByName.set(name, furi);
      styles.push(furi);
    }
    return furi;
  };

  const events: SubtitleItem[] = [];
  let karaokeLines = 0;
  let generated = 0;
  let usesFurigana = false;

  for (const line of script.events) {
    events.push(line);
    const effect = line.effect.trim().toLowerCase();
    if (line.comment || (effect !== "" && effect !== KARAOKE_EFFECT)) continue;
    const matching = templates.filter(
      (template) => template.all || template.source.style === line.style,
    );
    if (matching.length === 0) continue;
    const style = styleByName.get(line.style) ?? script.styles[0];
    if (!style) continue;
    karaokeLines += 1;
    const furiStyle =
      styleByName.get(`${style.Name}-furigana`) ?? furiganaStyleFor(style);
    const layout = layoutLine(line, style, furiStyle, script.info, measure);
    const lineVars: Record<string, number | string> = {
      layer: line.layer,
      lstart: line.start,
      lend: line.end,
      ldur: line.end - line.start,
      lmid: line.start + (line.end - line.start) / 2,
      style: line.style,
      actor: line.name,
      margin_l: layout.margins.l,
      margin_r: layout.margins.r,
      margin_v: layout.margins.v,
      margin_t: layout.margins.v,
      margin_b: layout.margins.v,
      syln: layout.syllables.length,
      li: karaokeLines,
      ...boxVars("l", layout.box),
      // Without a syllable, the short names refer to the line.
      ...boxVars("", layout.box),
      start: 0,
      end: line.end - line.start,
      mid: (line.end - line.start) / 2,
      dur: line.end - line.start,
      kdur: Math.round((line.end - line.start) / 10),
      i: 1,
    };

    for (const template of matching) {
      const textOf = (syl: LayoutSyllable) =>
        (template.keeptags && syl.tags ? `{${syl.tags}}` : "") + syl.text;
      const included = (syl: { blank: boolean; inlineFx: string }) =>
        (!template.noblank || !syl.blank) &&
        (template.fx === null || syl.inlineFx === template.fx);
      const fail = (error: unknown) =>
        warnings.push(
          `Template "${template.source.effect}": ${error instanceof Error ? error.message : String(error)}`,
        );
      const push = (rendered: Rendered, text: string, outputStyle: string) => {
        events.push(
          createSubtitleItem({
            ...line,
            start: Math.max(0, Math.round(rendered.start)),
            end: Math.max(0, Math.round(rendered.end)),
            layer: rendered.layer,
            style: outputStyle,
            effect: GENERATED_EFFECT,
            comment: false,
            text: rendered.text + text,
            id: crypto.randomUUID(),
          }),
        );
        generated += 1;
      };

      for (let j = 1; j <= template.loop; j++) {
        const render = (
          vars: Record<string, number | string>,
          timing: { start: number; end: number } | null,
        ) =>
          renderTemplate(
            template.source,
            line,
            {
              ...vars,
              j,
              maxj: template.loop,
            },
            timing,
          );
        try {
          if (template.kind === "pre-line") {
            push(render(lineVars, null), line.text, line.style);
          } else if (template.kind === "line") {
            // One output line; the template text goes before each syllable.
            const parts = layout.syllables
              .map((syl, index) =>
                included(syl)
                  ? render(sylVars(lineVars, syl, index), syl).text +
                    textOf(syl)
                  : null,
              )
              .filter((part): part is string => part !== null);
            // Only the line-level timing and layer are used; the text is the syllables'.
            if (parts.length > 0)
              push(
                { ...render(lineVars, null), text: "" },
                parts.join(""),
                line.style,
              );
          } else if (template.kind === "syl") {
            layout.syllables.forEach((syl, index) => {
              if (included(syl))
                push(
                  render(sylVars(lineVars, syl, index), syl),
                  textOf(syl).trim(),
                  line.style,
                );
            });
          } else {
            layout.furigana.forEach((furi, index) => {
              const blank = furi.text.trim() === "";
              if (!included({ blank, inlineFx: furi.inlineFx })) return;
              usesFurigana = true;
              push(
                render(sylVars(lineVars, furi, index), furi),
                furi.text.trim(),
                furiStyleOf(style).Name,
              );
            });
          }
        } catch (error) {
          fail(error);
        }
      }
    }
    // The source line is kept as a comment so the karaoke can be edited and applied again.
    const index = events.indexOf(line);
    events[index] = { ...line, comment: true, effect: KARAOKE_EFFECT };
  }

  return {
    script: {
      ...script,
      events,
      styles: usesFurigana ? styles : script.styles,
    },
    karaokeLines,
    generated,
    templates: templates.length,
    warnings: [...new Set(warnings)],
  };
};

/** Lines a template would read: dialogue lines with karaoke tags, for counting in the UI. */
export const countKaraokeLines = (script: AssScript): number =>
  script.events.filter((event) => hasKaraoke(event.text)).length;
