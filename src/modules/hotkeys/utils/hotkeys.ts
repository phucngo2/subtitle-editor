import { HOTKEYS, type HotkeyId } from "@/modules/hotkeys/config/hotkeys";

export type HotkeyBindings = Record<HotkeyId, readonly string[]>;
export type HotkeyOverrides = Partial<Record<HotkeyId, readonly string[]>>;

const MODIFIER_KEYS = new Set(["control", "meta", "shift", "alt", "os"]);

/**
 * Turns a key press into a binding such as "mod+shift+s", or null for a lone modifier key.
 * Keypad keys are matched by physical code so they work regardless of NumLock.
 */
export const eventToBinding = (e: KeyboardEvent): string | null => {
  const key = e.key.toLowerCase();
  if (MODIFIER_KEYS.has(key)) return null;
  let name = key === " " ? "space" : key;
  if (e.code.startsWith("Numpad")) name = e.code.toLowerCase();

  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push("mod");
  if (e.altKey) parts.push("alt");
  if (e.shiftKey) parts.push("shift");
  parts.push(name);
  return parts.join("+");
};

const KEY_LABELS: Record<string, string> = {
  space: "Space",
  arrowleft: "Left arrow",
  arrowright: "Right arrow",
  arrowup: "Up arrow",
  arrowdown: "Down arrow",
  backspace: "Backspace",
  delete: "Delete",
  enter: "Enter",
  numpadadd: "Numpad +",
  numpadsubtract: "Numpad -",
};

const MODIFIER_LABELS: Record<string, string> = {
  mod: "Ctrl/Cmd",
  alt: "Alt",
  shift: "Shift",
};

/** Human-readable hotkey text, e.g. "Ctrl/Cmd + Shift + S". */
export const formatBinding = (binding: string): string =>
  binding
    .split("+")
    .map((part) => {
      if (MODIFIER_LABELS[part]) return MODIFIER_LABELS[part];
      if (KEY_LABELS[part]) return KEY_LABELS[part];
      if (part.startsWith("numpad")) return `Numpad ${part.slice(6)}`;
      return part.toUpperCase();
    })
    .join(" + ");

/** Default bindings with any user overrides applied. */
export const resolveBindings = (overrides: HotkeyOverrides): HotkeyBindings => {
  const bindings = {} as HotkeyBindings;
  for (const def of HOTKEYS) {
    bindings[def.id] = overrides[def.id] ?? def.keys;
  }
  return bindings;
};

/** The action that owns a binding, or undefined when no action uses it. */
export const findActionForBinding = (
  bindings: HotkeyBindings,
  binding: string,
): HotkeyId | undefined =>
  (Object.keys(bindings) as HotkeyId[]).find((id) =>
    bindings[id].includes(binding),
  );

/** Returns the label of the action that already uses a binding, or null when it is free. */
export const findHotkeyConflict = (
  bindings: HotkeyBindings,
  binding: string,
): string | null => {
  const owner = findActionForBinding(bindings, binding);
  if (!owner) return null;
  return HOTKEYS.find((def) => def.id === owner)?.label ?? owner;
};
