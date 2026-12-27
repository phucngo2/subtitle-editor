import {
  Captions,
  Clock,
  FileText,
  Music,
  Palette,
  Replace,
  Settings,
  Sparkles,
  StretchHorizontal,
  type LucideIcon,
} from "lucide-react";
import type { HotkeyId } from "./hotkeys";

export type DialogId =
  | "styles"
  | "settings"
  | "find"
  | "shift"
  | "lead"
  | "karaoke"
  | "effects"
  | "exportText";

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
  { id: "karaoke", label: "Karaoke", icon: Music },
  { id: "effects", label: "Effects", icon: Sparkles },
];

/** Dialogs opened from the File menu. They appear in the modal title only. */
export const FILE_ITEMS: DialogItem[] = [
  { id: "exportText", label: "Export Text", icon: FileText },
];

export const APP_ICON = Captions;
