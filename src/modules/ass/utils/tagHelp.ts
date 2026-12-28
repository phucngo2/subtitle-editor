import { overrideTagName } from "./overrideTags";

const HELP: Record<string, string> = {
  b: "Bold: \\b1 enables, \\b0 disables.",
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
  be: "Edge blur passes: \\be1.",
  fr: "Z-axis rotation in degrees: \\fr45.",
  frz: "Z-axis rotation in degrees: \\frz45.",
  frx: "X-axis rotation in degrees: \\frx45.",
  fry: "Y-axis rotation in degrees: \\fry45.",
  fax: "Horizontal shear: \\fax0.2.",
  fay: "Vertical shear: \\fay0.2.",
  fad: "Fade in and out in milliseconds: \\fad(in,out).",
  fade: "Advanced fade: \\fade(a1,a2,a3,t1,t2,t3,t4).",
  clip: "Clip to a rectangle or vector drawing: \\clip(x1,y1,x2,y2).",
  iclip: "Inverse clip to a rectangle or vector drawing.",
  t: "Animate tags: \\t([t1,t2,][accel,]tags).",
  r: "Reset style: \\r or \\rStyleName.",
  q: "Wrapping mode: \\q0 through \\q3.",
  p: "Drawing mode: \\p1 enables, \\p0 disables.",
  pbo: "Drawing baseline offset: \\pbo10.",
  fe: "Font encoding: \\fe1.",
  k: "Karaoke duration in centiseconds: \\k20.",
  K: "Sweeping karaoke duration in centiseconds: \\K20.",
  kf: "Sweeping karaoke duration in centiseconds: \\kf20.",
  Kf: "Sweeping karaoke duration in centiseconds: \\Kf20.",
  ko: "Outline karaoke duration in centiseconds: \\ko20.",
  kt: "Karaoke start time in centiseconds: \\kt20.",
};

/** Contextual information for the tag immediately before the caret inside an override block. */
export const tagHelpAt = (text: string, caret: number): string | null => {
  const before = text.slice(0, caret);
  const open = before.lastIndexOf("{");
  if (open < 0 || before.lastIndexOf("}") > open) return null;
  const slash = before.lastIndexOf("\\");
  if (slash < open) return null;
  const typed = before.slice(slash);
  if (typed === "\\")
    return "Type an ASS override tag, such as \\b1 or \\pos(x,y).";
  const name = overrideTagName(typed);
  return name ? (HELP[name] ?? `ASS override tag: \\${name}.`) : null;
};
