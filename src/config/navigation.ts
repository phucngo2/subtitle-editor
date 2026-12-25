import {
  Captions,
  Clock,
  Palette,
  Replace,
  Settings,
  StretchHorizontal,
  type LucideIcon,
} from "lucide-react";
import type { HotkeyId } from "./hotkeys";

export type DialogId = "styles" | "settings" | "find" | "shift" | "lead";

type DialogItem = {
  id: DialogId;
  label: string;
  icon: LucideIcon;
  /** Registry action whose shortcut is shown next to the item. */
  hotkey?: HotkeyId;
};

export const NAV_ITEMS: DialogItem[] = [
  { id: "styles", label: "Styles", icon: Palette },
  { id: "settings", label: "Settings", icon: Settings },
];

export const EDIT_ITEMS: DialogItem[] = [
  { id: "find", label: "Find & Replace", icon: Replace, hotkey: "edit.find" },
  { id: "shift", label: "Time Shift", icon: Clock, hotkey: "edit.timeShift" },
  {
    id: "lead",
    label: "Lead In / Out",
    icon: StretchHorizontal,
    hotkey: "edit.leadIn",
  },
];

export const APP_ICON = Captions;
