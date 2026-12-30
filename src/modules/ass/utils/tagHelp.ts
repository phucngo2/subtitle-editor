import { overrideTagName } from "./overrideTags";

export const HELP: Record<string, string> = {
  b: "Bold: \\b1 enables, \\b0 disables, \\b700 sets a weight from 100 to 900.",
  i: "Italic: \\i1 enables, \\i0 disables.",
  u: "Underline: \\u1 enables, \\u0 disables.",
  s: "Strikeout: \\s1 enables, \\s0 disables.",
  fn: "Font name: \\fnArial.",
  fs: "Font size: \\fs40.",
  fscx: "Horizontal font scale: \\fscx100.",
  fscy: "Vertical font scale: \\fscy100.",
  fsp: "Character spacing: \\fsp2.",
  pos: "Position: \\pos(x,y).",
  move: "Movement: \\move(x1,y1,x2,y2[,t1,t2]).",
  org: "Rotation origin: \\org(x,y).",
  an: "Alignment: \\an1 through \\an9.",
  a: "Legacy alignment: \\a followed by an alignment number.",
  c: "Primary color: \\c&HBBGGRR&.",
  "1c": "Primary color: \\1c&HBBGGRR&.",
  "2c": "Secondary color: \\2c&HBBGGRR&.",
  "3c": "Outline color: \\3c&HBBGGRR&.",
  "4c": "Shadow color: \\4c&HBBGGRR&.",
  alpha: "Overall alpha: \\alpha&HAA&; 00 is opaque, FF is transparent.",
  "1a": "Primary alpha: \\1a&HAA&.",
  "2a": "Secondary alpha: \\2a&HAA&.",
  "3a": "Outline alpha: \\3a&HAA&.",
  "4a": "Shadow alpha: \\4a&HAA&.",
  bord: "Outline width: \\bord2.",
  xbord: "Horizontal outline width: \\xbord2.",
  ybord: "Vertical outline width: \\ybord2.",
  shad: "Shadow depth: \\shad2.",
  xshad: "Horizontal shadow offset: \\xshad2.",
  yshad: "Vertical shadow offset: \\yshad2.",
  blur: "Gaussian blur strength: \\blur1.",
  be: "Edge blur: \\be1 applies one pass, \\be0 disables it, \\be2 applies more passes.",
  fr: "Z-axis rotation in degrees: \\fr45.",
  frz: "Z-axis rotation in degrees: \\frz45.",
  frx: "X-axis rotation in degrees: \\frx45.",
  fry: "Y-axis rotation in degrees: \\fry45.",
  fax: "Horizontal shear: \\fax0.2.",
  fay: "Vertical shear: \\fay0.2.",
  fad: "Fade in and out in milliseconds: \\fad(in,out).",
  fade: "Advanced fade: \\fade(a1,a2,a3,t1,t2,t3,t4).",
  clip: "Clip to a rectangle \\clip(x1,y1,x2,y2) or to a drawing \\clip(commands).",
  iclip:
    "Inverse clip, hides the rectangle \\iclip(x1,y1,x2,y2) or drawing \\iclip(commands).",
  t: "Animate tags: \\t([t1,t2,][accel,]tags).",
  r: "Reset style: \\r or \\rStyleName.",
  q: "Wrapping mode: \\q0 through \\q3.",
  p: "Drawing mode: \\p1 enables, \\p0 disables.",
  pbo: "Drawing baseline offset: \\pbo10.",
  fe: "Font encoding: \\fe1.",
  k: "Karaoke duration in centiseconds: \\k20.",
  K: "Sweeping karaoke duration in centiseconds, same as \\kf: \\K20.",
  kf: "Sweeping karaoke duration in centiseconds, same as \\K: \\kf20.",
  ko: "Outline karaoke duration in centiseconds: \\ko20.",
  kt: "Karaoke start time in centiseconds: \\kt20.",
};

export type TagSuggestion = {
  /** Text shown in the list. */
  label: string;
  /** Text that replaces the typed prefix. */
  insert: string;
  description: string;
};
export type TagSuggestions = {
  /** Index where the typed prefix starts: the backslash for tags, the first letter for drawing commands. */
  start: number;
  items: TagSuggestion[];
};

/** Contextual information for the tag immediately before the caret inside an override block. */
export const tagHelpAt = (text: string, caret: number): string | null => {
  const before = text.slice(0, caret);
  const open = before.lastIndexOf("{");
  if (open < 0 || before.lastIndexOf("}") > open) return null;
  const slash = before.lastIndexOf("\\");
  if (slash < open) return null;
  const typed = before.slice(slash);
  const name = overrideTagName(typed);
  return name ? (HELP[name] ?? `ASS override tag: \\${name}.`) : null;
};

/** Escapes typed in subtitle text, outside override blocks. */
export const TEXT_ESCAPES: Record<string, string> = {
  N: "Line break: \\N starts a new line.",
  n: "Soft line break: \\n wraps at the edge of the screen, depending on the wrap style.",
  h: "Hard space: \\h is a space that does not wrap.",
};

/** Drawing commands used between \p1 and \p0, outside override blocks. */
export const DRAWING_COMMANDS: Record<string, string> = {
  m: "Move the pen to x y without drawing: m x y.",
  n: "Move the pen to x y without closing the current shape: n x y.",
  l: "Draw a line to x y: l x y.",
  b: "Draw a cubic Bezier curve: b x1 y1 x2 y2 x3 y3.",
  s: "Draw a cubic b-spline through the points: s x1 y1 x2 y2 ...",
  p: "Extend the b-spline to x y: p x y.",
  c: "Close the b-spline.",
};

/** Whether the last drawing-mode tag before the caret turns drawing on, that is \p with a value above 0. */
const isDrawingMode = (before: string): boolean => {
  let drawing = false;
  for (const block of before.matchAll(/\{([^}]*)\}/g)) {
    for (const tag of block[1].matchAll(/\\p(\d+)/g)) {
      drawing = Number(tag[1]) > 0;
    }
  }
  return drawing;
};

/**
 * Suggestions for the prefix typed at the caret. A backslash starts a tag: inside an override block these are
 * override tags, and outside one they are text escapes. In drawing mode, a typed letter suggests a drawing command.
 * A complete tag name is not suggested again, so accepting it closes the list. Drawing commands insert a trailing
 * space, so they are suggested even when fully typed.
 */
export const tagSuggestionsAt = (
  text: string,
  caret: number,
): TagSuggestions | null => {
  const before = text.slice(0, caret);
  const open = before.lastIndexOf("{");
  const inBlock = open >= 0 && before.lastIndexOf("}") < open;
  const match = /\\([0-9A-Za-z]*)$/.exec(before);
  if (match) {
    const typed = match[1];
    const names = inBlock ? HELP : TEXT_ESCAPES;
    const items = Object.entries(names)
      .filter(([name]) => name !== typed && name.startsWith(typed))
      .map(([name, description]) => ({
        label: `\\${name}`,
        insert: `\\${name}`,
        description,
      }));
    return items.length > 0 ? { start: match.index, items } : null;
  }
  if (inBlock || !isDrawingMode(before)) return null;
  const word = /(^|\s)([A-Za-z]+)$/.exec(before);
  if (!word) return null;
  const typed = word[2];
  const items = Object.entries(DRAWING_COMMANDS)
    .filter(([name]) => name.startsWith(typed))
    .map(([name, description]) => ({
      label: name,
      insert: `${name} `,
      description,
    }));
  return items.length > 0
    ? { start: word.index + word[1].length, items }
    : null;
};
