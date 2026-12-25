import { useAtomValue } from "jotai";
import type { HotkeyId } from "../config/hotkeys";
import { hotkeyBindingsAtom } from "../state/hotkeys";
import { formatBinding } from "../utils/hotkeys";

/** Returns a lookup that gives the primary hotkey text for an action, e.g. "Ctrl/Cmd + Z". Empty when unbound. */
export const useHotkeyLabels = () => {
  const bindings = useAtomValue(hotkeyBindingsAtom);
  return (id: HotkeyId): string => {
    const primary = bindings[id][0];
    return primary ? formatBinding(primary) : "";
  };
};
