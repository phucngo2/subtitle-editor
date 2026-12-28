import type { AssScript, SubtitleItem } from "@/modules/ass/utils/types";

/** Used when PlayResX/Y is missing or invalid, matching the editor's default script. */
const DEFAULT_RES = { x: 1920, y: 1080 };

export type Resolution = { x: number; y: number };

export type Margins = {
  left: number;
  right: number;
  top: number;
  bottom: number;
};

/**
 * How the source frame maps onto the destination, as in Aegisub's Resample Resolution.
 * - stretch: each axis scales independently.
 * - addBorders: keep the aspect ratio and centre the frame, adding borders.
 * - removeBorders: keep the aspect ratio and crop the overflow.
 * - manual: stretch, then apply the given offsets.
 */
export type ResampleMode =
  "stretch" | "addBorders" | "removeBorders" | "manual";

export type ResampleOptions = {
  source: Resolution;
  target: Resolution;
  mode: ResampleMode;
  /** Only used in manual mode. */
  manualOffsets: Margins;
};

export type ResampleTransform = {
  scaleX: number;
  scaleY: number;
  /** Factors for horizontal and vertical sizes (font size, outline, spacing). */
  fontX: number;
  fontY: number;
  offsets: Margins;
};

const NO_OFFSETS: Margins = { left: 0, right: 0, top: 0, bottom: 0 };

export const readPlayRes = (script: AssScript): Resolution => {
  const x = Number(script.info.PlayResX);
  const y = Number(script.info.PlayResY);
  return {
    x: Number.isFinite(x) && x > 0 ? x : DEFAULT_RES.x,
    y: Number.isFinite(y) && y > 0 ? y : DEFAULT_RES.y,
  };
};

export const computeTransform = ({
  source,
  target,
  mode,
  manualOffsets,
}: ResampleOptions): ResampleTransform => {
  const sx = target.x / source.x;
  const sy = target.y / source.y;
  if (mode === "addBorders" || mode === "removeBorders") {
    const s = mode === "addBorders" ? Math.min(sx, sy) : Math.max(sx, sy);
    const offX = (target.x - source.x * s) / 2;
    const offY = (target.y - source.y * s) / 2;
    return {
      scaleX: s,
      scaleY: s,
      fontX: s,
      fontY: s,
      offsets: { left: offX, right: offX, top: offY, bottom: offY },
    };
  }
  return {
    scaleX: sx,
    scaleY: sy,
    fontX: sx,
    fontY: sy,
    offsets: mode === "manual" ? manualOffsets : NO_OFFSETS,
  };
};

const round = (value: number) => Math.round(value * 100) / 100;
const format = (value: number) => String(round(value));

const NUMBER_ONLY = /^\s*-?[\d.]+\s*$/;
const NUMBER = /-?[\d.]+/;
const BLOCK = /\{[^}]*\}/g;

/**
 * Maps the first `count` comma-separated numbers of a tag's arguments.
 * Arguments alternate x, y, x, y, so the index picks the axis.
 */
const mapCoordinates = (
  args: string,
  count: number,
  t: ResampleTransform,
): string =>
  args
    .split(",")
    .map((part, index) => {
      if (index >= count || !NUMBER_ONLY.test(part)) return part;
      const value = Number(part);
      const mapped =
        index % 2 === 0
          ? value * t.scaleX + t.offsets.left
          : value * t.scaleY + t.offsets.top;
      return part.replace(NUMBER, format(mapped));
    })
    .join(",");

/** Maps position, origin, move and rectangle clip tags. Drawing clips are left alone. */
const transformCoordinateTags = (block: string, t: ResampleTransform): string =>
  block
    .replace(
      /\\(pos|org)\(([^)]*)\)/g,
      (_, tag: string, args: string) =>
        `\\${tag}(${mapCoordinates(args, 2, t)})`,
    )
    .replace(
      /\\move\(([^)]*)\)/g,
      (_, args: string) => `\\move(${mapCoordinates(args, 4, t)})`,
    )
    .replace(/\\clip\(([^)]*)\)/g, (match, args: string) =>
      args.split(",").length === 4
        ? `\\clip(${mapCoordinates(args, 4, t)})`
        : match,
    );

/** Scales size tags. Each regex excludes longer tags such as \fsp, \fscx, and \xbord. */
const transformSizeTags = (block: string, t: ResampleTransform): string =>
  block
    .replace(
      /\\(fs|bord|shad|ybord|yshad)(-?[\d.]+)/g,
      (_, tag: string, n: string) => `\\${tag}${format(Number(n) * t.fontY)}`,
    )
    .replace(
      /\\(xbord|xshad|fsp)(-?[\d.]+)/g,
      (_, tag: string, n: string) => `\\${tag}${format(Number(n) * t.fontX)}`,
    );

/** Margins can't go negative, which can happen when cropping with a negative offset. */
const scaleMargin = (value: number, scale: number, offset: number) =>
  Math.max(0, round(value * scale + offset));

const scaleStyleValue = (value: string, factor: number) =>
  value.trim() !== "" && Number.isFinite(Number(value))
    ? format(Number(value) * factor)
    : value;

const transformStyle = (
  style: Record<string, string>,
  t: ResampleTransform,
): Record<string, string> => {
  const next = { ...style };
  const scaleNumeric = (key: string, factor: number) => {
    if (key in next) next[key] = scaleStyleValue(next[key], factor);
  };
  const scaleMarginKey = (key: string, scale: number, offset: number) => {
    if (key in next && Number.isFinite(Number(next[key]))) {
      next[key] = format(scaleMargin(Number(next[key]), scale, offset));
    }
  };
  scaleNumeric("Fontsize", t.fontY);
  scaleNumeric("Outline", t.fontY);
  scaleNumeric("Shadow", t.fontY);
  scaleNumeric("Spacing", t.fontX);
  scaleMarginKey("MarginL", t.scaleX, t.offsets.left);
  scaleMarginKey("MarginR", t.scaleX, t.offsets.right);
  // ASS has one vertical margin, so asymmetric offsets are averaged.
  scaleMarginKey("MarginV", t.scaleY, (t.offsets.top + t.offsets.bottom) / 2);
  return next;
};

/**
 * Rescales the script to `target`. Coordinates, sizes, and margins are mapped
 * through the transform from `computeTransform`. A margin of 0 on an event
 * means "use the style's margin", so it stays 0.
 */
export const resampleScript = (
  script: AssScript,
  options: ResampleOptions,
): AssScript => {
  const t = computeTransform(options);

  const events: SubtitleItem[] = script.events.map((event) => {
    const margin = (value: number, scale: number, offset: number) =>
      value === 0 ? 0 : scaleMargin(value, scale, offset);
    return {
      ...event,
      marginL: margin(event.marginL, t.scaleX, t.offsets.left),
      marginR: margin(event.marginR, t.scaleX, t.offsets.right),
      marginV: margin(
        event.marginV,
        t.scaleY,
        (t.offsets.top + t.offsets.bottom) / 2,
      ),
      text: event.text.replace(BLOCK, (block) =>
        transformSizeTags(transformCoordinateTags(block, t), t),
      ),
    };
  });

  return {
    ...script,
    info: {
      ...script.info,
      PlayResX: String(options.target.x),
      PlayResY: String(options.target.y),
    },
    styles: script.styles.map((style) => transformStyle(style, t)),
    events,
  };
};
