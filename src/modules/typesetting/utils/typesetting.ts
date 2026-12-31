import {
  listOverrideTags,
  mapOverrideTags,
} from "@/modules/ass/utils/overrideTags";

export type Point = { x: number; y: number };
export type ClipRect = { x1: number; y1: number; x2: number; y2: number };

/** Typesetting override tags read from or written to an event's text. Unset tags are null. */
export type TypesettingTags = {
  pos: Point | null;
  org: Point | null;
  frz: number | null;
  fscx: number | null;
  fscy: number | null;
  clip: ClipRect | null;
};

const NUM = String.raw`(-?[\d.]+)`;
const TAG_SOURCE: Record<keyof TypesettingTags, string> = {
  pos: String.raw`\\pos\(\s*${NUM}\s*,\s*${NUM}\s*\)`,
  org: String.raw`\\org\(\s*${NUM}\s*,\s*${NUM}\s*\)`,
  frz: String.raw`\\frz${NUM}`,
  fscx: String.raw`\\fscx${NUM}`,
  fscy: String.raw`\\fscy${NUM}`,
  clip: String.raw`\\i?clip\(\s*${NUM}\s*,\s*${NUM}\s*,\s*${NUM}\s*,\s*${NUM}\s*\)`,
};

const BLOCK = /\{[^}]*\}/g;

const formatNumber = (value: number) => String(Math.round(value * 100) / 100);

const serializeTag = (
  key: keyof TypesettingTags,
  value: NonNullable<TypesettingTags[keyof TypesettingTags]>,
): string => {
  switch (key) {
    case "pos":
    case "org": {
      const p = value as Point;
      return `\\${key}(${formatNumber(p.x)},${formatNumber(p.y)})`;
    }
    case "clip":
      return serializeClip(value as ClipRect, false);
    default:
      return `\\${key}${formatNumber(value as number)}`;
  }
};

/** `\iclip` hides the inside of the rectangle instead of the outside. */
const serializeClip = (c: ClipRect, inverse: boolean): string =>
  `\\${inverse ? "iclip" : "clip"}(${formatNumber(c.x1)},${formatNumber(c.y1)},${formatNumber(c.x2)},${formatNumber(c.y2)})`;

/** True when the rectangle clip is written as `\iclip`. False when there is no rectangle clip. */
export const readClipInverse = (text: string): boolean =>
  listOverrideTags(text).some((tag) => /^\\iclip\(/.test(tag));

/** Switches the rectangle clip between `\clip` and `\iclip`. Text without a rectangle clip is returned unchanged. */
export const setClipInverse = (text: string, inverse: boolean): string =>
  hasTypesettingTag(text, "clip")
    ? mapOverrideTags(text, (tag) =>
        tag.replace(/^\\i?clip\(/, inverse ? "\\iclip(" : "\\clip("),
      )
    : text;

/** True when the tag appears in any override block of `text`. */
export const hasTypesettingTag = (
  text: string,
  key: keyof TypesettingTags,
): boolean =>
  listOverrideTags(text).some((tag) =>
    new RegExp(`^${TAG_SOURCE[key]}`).test(tag),
  );

/** Reads the typesetting tags from every override block. The first occurrence of each tag wins. */
export const readTypesettingTags = (text: string): TypesettingTags => {
  const tags = listOverrideTags(text);
  const first = (key: keyof TypesettingTags) =>
    tags
      .map((tag) => new RegExp(`^${TAG_SOURCE[key]}`).exec(tag))
      .find((match) => match !== null);
  const pos = first("pos");
  const org = first("org");
  const frz = first("frz");
  const fscx = first("fscx");
  const fscy = first("fscy");
  const clip = first("clip");
  return {
    pos: pos ? { x: Number(pos[1]), y: Number(pos[2]) } : null,
    org: org ? { x: Number(org[1]), y: Number(org[2]) } : null,
    frz: frz ? Number(frz[1]) : null,
    fscx: fscx ? Number(fscx[1]) : null,
    fscy: fscy ? Number(fscy[1]) : null,
    clip: clip
      ? {
          x1: Number(clip[1]),
          y1: Number(clip[2]),
          x2: Number(clip[3]),
          y2: Number(clip[4]),
        }
      : null,
  };
};

/**
 * Writes the given tags into `text`. A tag already present is replaced in every block. A new tag is
 * added to the start of the first override block, or a new block is created when there is none.
 */
export const writeTypesettingTags = (
  text: string,
  tags: Partial<TypesettingTags>,
): string => {
  let result = text;
  for (const key of Object.keys(tags) as (keyof TypesettingTags)[]) {
    const value = tags[key];
    if (value === null || value === undefined) continue;
    // An edited rectangle keeps the \clip or \iclip form it already has.
    const tag =
      key === "clip"
        ? serializeClip(value as ClipRect, readClipInverse(result))
        : serializeTag(key, value);
    if (hasTypesettingTag(result, key)) {
      const pattern = new RegExp(`^${TAG_SOURCE[key]}`);
      result = mapOverrideTags(result, (existing) =>
        existing.replace(pattern, tag),
      );
    } else if (/\{[^}]*\}/.test(result)) {
      result = result.replace("{", `{${tag}`);
    } else {
      result = `{${tag}}${result}`;
    }
  }
  return result;
};

/** Alignment from `\an`, or the style's alignment when the text does not override it. */
export const readAlignment = (text: string, styleAlignment: number): number => {
  const m = listOverrideTags(text)
    .map((tag) => /^\\an(\d)/.exec(tag))
    .find((match) => match !== null);
  return m ? Number(m[1]) : styleAlignment;
};

/** Plain text used for measuring: override blocks and \N line breaks removed. */
export const visibleText = (text: string): string =>
  text.replace(BLOCK, "").replace(/\\[Nn]/g, " ");

/** Horizontal alignment of a numpad-style alignment value: 0 left, 1 centre, 2 right. */
export const alignmentColumn = (alignment: number): number =>
  (alignment - 1) % 3;

/** Vertical alignment of a numpad-style alignment value: 0 bottom, 1 middle, 2 top. */
export const alignmentRow = (alignment: number): number =>
  Math.floor((alignment - 1) / 3);

/** Top-left corner of a w×h text box whose anchor point sits at `anchor`, following the alignment like libass. */
export const boxOrigin = (
  alignment: number,
  anchor: Point,
  width: number,
  height: number,
): Point => ({
  x: anchor.x - [0, width / 2, width][alignmentColumn(alignment)],
  y: anchor.y - [height, height / 2, 0][alignmentRow(alignment)],
});

/**
 * Where libass places the anchor when the text has no `\pos`: the alignment's edge, inset by the margins.
 * Used to show a handle before the first drag writes `\pos`.
 */
export const defaultAnchor = (
  alignment: number,
  margins: { left: number; right: number; vertical: number },
  playRes: { x: number; y: number },
): Point => {
  const column = alignmentColumn(alignment);
  const row = alignmentRow(alignment);
  const x =
    column === 0
      ? margins.left
      : column === 2
        ? playRes.x - margins.right
        : playRes.x / 2;
  const y =
    row === 0
      ? playRes.y - margins.vertical
      : row === 2
        ? margins.vertical
        : playRes.y / 2;
  return { x, y };
};
