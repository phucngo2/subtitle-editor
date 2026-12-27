export type Rgb = { r: number; g: number; b: number };
export type Hsl = { h: number; s: number; l: number };
export type Hsv = { h: number; s: number; v: number };

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const toByte = (value: number) => clamp(Math.round(value), 0, 255);

/** Returns the sector's RGB contribution for hue `h` given chroma `c` and secondary `x`. */
const sector = (h: number, c: number, x: number): [number, number, number] => {
  const hh = ((h % 360) + 360) % 360;
  if (hh < 60) return [c, x, 0];
  if (hh < 120) return [x, c, 0];
  if (hh < 180) return [0, c, x];
  if (hh < 240) return [0, x, c];
  if (hh < 300) return [x, 0, c];
  return [c, 0, x];
};

/** Hue in degrees [0, 360), saturation and lightness/value in percent [0, 100]. */
const hueOf = (r: number, g: number, b: number, max: number, delta: number) => {
  if (delta === 0) return 0;
  let h: number;
  if (max === r) h = ((g - b) / delta) % 6;
  else if (max === g) h = (b - r) / delta + 2;
  else h = (r - g) / delta + 4;
  return (h * 60 + 360) % 360;
};

export const rgbToHsv = ({ r, g, b }: Rgb): Hsv => {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const delta = max - Math.min(rn, gn, bn);
  return {
    h: hueOf(rn, gn, bn, max, delta),
    s: max === 0 ? 0 : (delta / max) * 100,
    v: max * 100,
  };
};

export const hsvToRgb = ({ h, s, v }: Hsv): Rgb => {
  const sn = clamp(s, 0, 100) / 100;
  const vn = clamp(v, 0, 100) / 100;
  const c = vn * sn;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = vn - c;
  const [r, g, b] = sector(h, c, x);
  return {
    r: toByte((r + m) * 255),
    g: toByte((g + m) * 255),
    b: toByte((b + m) * 255),
  };
};

export const rgbToHsl = (rgb: Rgb): Hsl => {
  const { h, s, v } = rgbToHsv(rgb);
  const vn = v / 100;
  const sn = s / 100;
  const l = vn * (1 - sn / 2);
  const sl = l === 0 || l === 1 ? 0 : (vn - l) / Math.min(l, 1 - l);
  return { h, s: sl * 100, l: l * 100 };
};

export const hslToRgb = ({ h, s, l }: Hsl): Rgb => {
  const sn = clamp(s, 0, 100) / 100;
  const ln = clamp(l, 0, 100) / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = ln - c / 2;
  const [r, g, b] = sector(h, c, x);
  return {
    r: toByte((r + m) * 255),
    g: toByte((g + m) * 255),
    b: toByte((b + m) * 255),
  };
};

export const rgbToHex = ({ r, g, b }: Rgb): string =>
  `#${[r, g, b]
    .map((v) => toByte(v).toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()}`;

export const hexToRgb = (value: string): Rgb | null => {
  const match = /^#?([0-9a-f]{6})$/i.exec(value.trim());
  if (!match) return null;
  const n = Number.parseInt(match[1], 16);
  return { r: (n >> 16) & 0xff, g: (n >> 8) & 0xff, b: n & 0xff };
};

/** Writes `&H00BBGGRR&`. ASS stores channels in BGR order. */
export const rgbToAssColor = ({ r, g, b }: Rgb): string =>
  `&H00${[b, g, r]
    .map((v) => toByte(v).toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()}&`;

/** Reads `&HBBGGRR&` or `&HAABBGGRR&`. The alpha byte is ignored. */
export const assColorToRgb = (value: string): Rgb | null => {
  const match = /^&H(?:[0-9a-f]{2})?([0-9a-f]{6})&?$/i.exec(value.trim());
  if (!match) return null;
  const n = Number.parseInt(match[1], 16);
  return { r: n & 0xff, g: (n >> 8) & 0xff, b: (n >> 16) & 0xff };
};

/**
 * Maps a pointer position to a pixel of the source video. Returns null when the pointer is in the
 * letterbox outside the picture. `rect` is the video element's box, and `picture` is its fitted viewport.
 */
export const pointerToVideoPixel = (
  clientX: number,
  clientY: number,
  rect: { left: number; top: number },
  picture: { left: number; top: number; width: number; height: number },
  videoWidth: number,
  videoHeight: number,
): { x: number; y: number } | null => {
  const px = clientX - rect.left - picture.left;
  const py = clientY - rect.top - picture.top;
  if (px < 0 || py < 0 || px >= picture.width || py >= picture.height)
    return null;
  return {
    x: Math.min(videoWidth - 1, Math.floor((px / picture.width) * videoWidth)),
    y: Math.min(
      videoHeight - 1,
      Math.floor((py / picture.height) * videoHeight),
    ),
  };
};
