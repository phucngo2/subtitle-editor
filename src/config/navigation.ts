import {
  Captions,
  Clock,
  FileText,
  Palette,
  Replace,
  Settings,
  StretchHorizontal,
  type LucideIcon,
} from "lucide-react";
import type { HotkeyId } from "./hotkeys";

export type DialogId =
  "styles" | "settings" | "find" | "shift" | "lead" | "exportText";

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

/** Dialogs opened from the File menu. They appear in the modal title only. */
export const FILE_ITEMS: DialogItem[] = [
  { id: "exportText", label: "Export Text", icon: FileText },
];

export const APP_ICON = Captions;
