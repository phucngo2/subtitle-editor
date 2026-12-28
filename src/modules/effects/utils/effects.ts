import type { SubtitleItem } from "@/modules/ass/utils/types";

export type EffectSpec =
  | { kind: "none" }
  | { kind: "banner"; delayMs: number; leftToRight: boolean }
  | {
      kind: "scroll up" | "scroll down";
      /** Start of the scroll range, in script pixels. */
      y1: number;
      /** End of the scroll range, in script pixels. */
      y2: number;
      delayMs: number;
    };

/** Builds the ASS Effect column value. Returns an empty string for no effect. */
export const effectField = (spec: EffectSpec): string => {
  switch (spec.kind) {
    case "none":
      return "";
    case "banner":
      return `Banner;${Math.max(0, spec.delayMs)};${spec.leftToRight ? 1 : 0}`;
    case "scroll up":
    case "scroll down":
      return `${spec.kind};${spec.y1};${spec.y2};${Math.max(0, spec.delayMs)}`;
  }
};

const removeTag = (text: string, pattern: RegExp): string =>
  text.replace(/\{([^}]*)\}/g, (_block, body: string) => {
    const rest = body.replace(pattern, "");
    return rest ? `{${rest}}` : "";
  });

/** Sets `\fad(in,out)` at the start of the subtitle, replacing any existing fade. Zero values remove the fade. */
export const setFadeTag = (
  text: string,
  fadeInMs: number,
  fadeOutMs: number,
): string => {
  const stripped = removeTag(text, /\\fad\([^)]*\)/gi);
  if (fadeInMs <= 0 && fadeOutMs <= 0) return stripped;
  return `{\\fad(${Math.max(0, fadeInMs)},${Math.max(0, fadeOutMs)})}${stripped}`;
};

/** Sets `\move(x1,y1,x2,y2)` at the start of the subtitle, replacing any existing move. Null removes it. */
export const setMoveTag = (
  text: string,
  move: { x1: number; y1: number; x2: number; y2: number } | null,
): string => {
  const stripped = removeTag(text, /\\move\([^)]*\)/gi);
  if (!move) return stripped;
  const { x1, y1, x2, y2 } = move;
  return `{\\move(${x1},${y1},${x2},${y2})}${stripped}`;
};

export type EffectEdit = {
  /** Undefined keeps each subtitle's current Effect field. */
  effect?: EffectSpec;
  /** Undefined keeps the current fade. Zero values remove it. */
  fade?: { inMs: number; outMs: number };
  /** Undefined keeps the current move. Null removes it. */
  move?: { x1: number; y1: number; x2: number; y2: number } | null;
};

/** Applies an effect edit to the subtitles in `ids`. Other subtitles are returned unchanged. */
export const applyEffectEdits = (
  events: SubtitleItem[],
  ids: Set<string>,
  edit: EffectEdit,
): SubtitleItem[] =>
  events.map((event) => {
    if (!ids.has(event.id)) return event;
    let text = event.text;
    if (edit.fade) text = setFadeTag(text, edit.fade.inMs, edit.fade.outMs);
    if (edit.move !== undefined) text = setMoveTag(text, edit.move);
    const effect = edit.effect ? effectField(edit.effect) : event.effect;
    return { ...event, text, effect };
  });
