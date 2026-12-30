import {
  listOverrideTags,
  mapOverrideTags,
} from "@/modules/ass/utils/overrideTags";
import type { ClipRect, Point } from "./typesetting";

const num = (value: number) => String(Math.round(value * 100) / 100);

/** Drawing path for a rectangle from the origin to (`width`, `height`), for `\p1` drawings and vector clips. */
export const rectanglePath = (width: number, height: number): string =>
  `m 0 0 l ${num(width)} 0 ${num(width)} ${num(height)} 0 ${num(height)}`;

/** Drawing path for a circle centred on the origin. Four cubic Béziers approximate the curve. */
export const circlePath = (radius: number): string => {
  const r = num(radius);
  const k = num(radius * 0.5523);
  const nr = num(-radius);
  const nk = num(-radius * 0.5523);
  return [
    `m 0 ${nr}`,
    `b ${k} ${nr} ${r} ${nk} ${r} 0`,
    `b ${r} ${k} ${k} ${r} 0 ${r}`,
    `b ${nk} ${r} ${nr} ${k} ${nr} 0`,
    `b ${nr} ${nk} ${nk} ${nr} 0 ${nr}`,
  ].join(" ");
};

/** Drawing path through the points: the first is a move, the rest are straight lines. */
export const polygonPath = (points: Point[]): string => {
  if (points.length === 0) return "";
  const [first, ...rest] = points;
  const head = `m ${num(first.x)} ${num(first.y)}`;
  if (rest.length === 0) return head;
  return `${head} l ${rest.map((p) => `${num(p.x)} ${num(p.y)}`).join(" ")}`;
};

/**
 * Maps canvas points into a drawing's coordinates, undoing the line's `\fscx`, `\fscy` and `\frz`
 * so the drawing renders where it was drawn. The drawing starts at `position`, and the scale and
 * rotation pivot on `pivot` (`\org`, or the position when there is none). Positive `\frz` turns
 * counter-clockwise on screen, as in the rotate handle.
 */
export const toDrawingSpace = (
  points: Point[],
  position: Point,
  pivot: Point,
  transform: { scaleX: number; scaleY: number; rotation: number },
): Point[] => {
  const theta = (transform.rotation * Math.PI) / 180;
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  // A zero scale cannot be inverted, so it is treated as 100%.
  const sx = transform.scaleX / 100 || 1;
  const sy = transform.scaleY / 100 || 1;
  return points.map((q) => {
    const dx = q.x - pivot.x;
    const dy = q.y - pivot.y;
    // Undo the rotation, then the scale, about the pivot.
    const rx = (dx * cos - dy * sin) / sx;
    const ry = (dx * sin + dy * cos) / sy;
    return {
      x: pivot.x - position.x + rx,
      y: pivot.y - position.y + ry,
    };
  });
};

/** Wraps a drawing path in `{\p<level>}…{\p0}`. Level 1 is 1× scale; each higher level is a power of two. */
export const drawingBlock = (path: string, level: 1 | 2 | 3 | 4 = 1): string =>
  `{\\p${level}}${path}{\\p0}`;

/** A rectangular clip, or its inverse with `\iclip`, which hides the inside of the rectangle. */
export const rectClipTag = (rect: ClipRect, inverse = false): string =>
  `\\${inverse ? "iclip" : "clip"}(${num(rect.x1)},${num(rect.y1)},${num(rect.x2)},${num(rect.y2)})`;

/** A vector clip from a drawing path, such as `rectanglePath` or `polygonPath`. */
export const vectorClipTag = (path: string, inverse = false): string =>
  `\\${inverse ? "iclip" : "clip"}(${path})`;

/** A `\move` tag. Times in ms are optional; without them the move spans the whole line. */
export const moveTag = (
  from: Point,
  to: Point,
  times?: { start: number; end: number },
): string => {
  const values = [from.x, from.y, to.x, to.y].map(num);
  if (times)
    values.push(String(Math.round(times.start)), String(Math.round(times.end)));
  return `\\move(${values.join(",")})`;
};

export type MoveTag = {
  from: Point;
  to: Point;
  times: { start: number; end: number } | null;
};

/** Reads the first `\move` in the text, or null when there is none. */
export const readMove = (text: string): MoveTag | null => {
  for (const tag of listOverrideTags(text)) {
    const match =
      /^\\move\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*(?:,\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*)?\)/.exec(
        tag,
      );
    if (!match) continue;
    const [, x1, y1, x2, y2, t1, t2] = match.map((value) =>
      value === undefined ? undefined : Number(value),
    );
    return {
      from: { x: x1!, y: y1! },
      to: { x: x2!, y: y2! },
      times: t1 === undefined ? null : { start: t1, end: t2! },
    };
  }
  return null;
};

/**
 * Removes every top-level tag matching `pattern` from all blocks, then adds `tag` (when not null)
 * as the first tag of the first block, or in a new block when there is none.
 */
export const replaceTag = (
  text: string,
  pattern: RegExp,
  tag: string | null,
): string => {
  const stripped = mapOverrideTags(text, (existing) =>
    pattern.test(existing) ? "" : existing,
  );
  if (tag === null) return stripped;
  return /\{[^}]*\}/.test(stripped)
    ? stripped.replace("{", `{${tag}`)
    : `{${tag}}${stripped}`;
};

/** Writes the move, or removes every `\move` when `move` is null. */
export const writeMove = (text: string, move: MoveTag | null): string =>
  replaceTag(
    text,
    /^\\move\(/,
    move ? moveTag(move.from, move.to, move.times ?? undefined) : null,
  );

/**
 * Sets the start or end of the move to `point`, at `offsetMs` from the line start. The time is
 * clamped to the line, and the other end keeps its existing point and time.
 */
export const moveAtTime = (
  text: string,
  point: Point,
  edge: "start" | "end",
  offsetMs: number,
  durationMs: number,
): string => {
  const current = readMove(text);
  const at = Math.min(Math.max(offsetMs, 0), durationMs);
  const move: MoveTag =
    edge === "start"
      ? {
          from: point,
          to: current?.to ?? point,
          times: {
            start: at,
            end: Math.max(at, current?.times?.end ?? durationMs),
          },
        }
      : {
          from: current?.from ?? point,
          to: point,
          times: {
            start: Math.min(current?.times?.start ?? 0, at),
            end: at,
          },
        };
  return writeMove(text, move);
};

/** Shifts points so the smallest x and y become 0, the origin of the drawing's bounding box. */
export const normalizePoints = (points: Point[]): Point[] => {
  if (points.length === 0) return [];
  const minX = Math.min(...points.map((p) => p.x));
  const minY = Math.min(...points.map((p) => p.y));
  return points.map((p) => ({ x: p.x - minX, y: p.y - minY }));
};

/** Tags that set where a drawing is placed and aligned. A placement replaces them. */
const PLACEMENT_TAG = /^\\(an\d|pos\(|move\()/;

/**
 * Replaces the visible text with a drawing block. Override tags are kept, except `\p` drawing
 * level tags, which the drawing block sets itself. When a placement is given, it replaces the
 * tags that align and position the drawing; scale, rotation and other tags are kept, as Aegisub does.
 */
export const drawingText = (
  text: string,
  path: string,
  placement: string[] = [],
): string => {
  const kept = listOverrideTags(text).filter(
    (tag) =>
      !/^\\p\d/.test(tag) && !(placement.length > 0 && PLACEMENT_TAG.test(tag)),
  );
  const tags = [...placement, ...kept];
  const prefix = tags.length > 0 ? `{${tags.join("")}}` : "";
  return `${prefix}${drawingBlock(path)}`;
};

/** Removes every drawing block, `{\p1}…{\p0}`, leaving the other override tags in place. */
export const removeDrawing = (text: string): string =>
  text.replace(/\{\\p[1-4]\}[^{]*(?:\{\\p0\})?/g, "");
