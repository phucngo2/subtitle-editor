import { useAtomValue } from "jotai";
import type { HotkeyId } from "@/modules/hotkeys/config/hotkeys";
import { hotkeyBindingsAtom } from "@/modules/hotkeys/state/hotkeys";
import { formatBinding } from "@/modules/hotkeys/utils/hotkeys";

/** Returns a lookup that gives the primary hotkey text for an action, e.g. "Ctrl/Cmd + Z". Empty when unbound. */
export const useHotkeyLabels = () => {
  const bindings = useAtomValue(hotkeyBindingsAtom);
  return (id: HotkeyId): string => {
    const primary = bindings[id][0];
    return primary ? formatBinding(primary) : "";
  };
};
