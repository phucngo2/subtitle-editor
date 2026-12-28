import { atom } from "jotai";
import { atomWithStorage } from "jotai/utils";
import {
  resolveBindings,
  type HotkeyBindings,
  type HotkeyOverrides,
} from "@/modules/hotkeys/utils/hotkeys";

/** User-changed bindings only. Actions missing here use their default keys. */
export const hotkeyOverridesAtom = atomWithStorage<HotkeyOverrides>(
  "editor.hotkeys",
  {},
);

/** True while the settings dialog waits for a new key. Stops Esc from closing the dialog. */
export const hotkeyCapturingAtom = atom(false);

/** The bindings in effect: defaults with overrides applied. */
export const hotkeyBindingsAtom = atom<HotkeyBindings>((get) =>
  resolveBindings(get(hotkeyOverridesAtom)),
);
