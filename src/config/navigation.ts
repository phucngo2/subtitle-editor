import {
  Captions,
  Clock,
  Palette,
  Replace,
  Settings,
  type LucideIcon,
} from "lucide-react";

export type DialogId = "styles" | "settings" | "find" | "shift";

type DialogItem = { id: DialogId; label: string; icon: LucideIcon };

export const NAV_ITEMS: DialogItem[] = [
  { id: "styles", label: "Styles", icon: Palette },
  { id: "settings", label: "Settings", icon: Settings },
];

export const EDIT_ITEMS: DialogItem[] = [
  { id: "find", label: "Find & Replace", icon: Replace },
  { id: "shift", label: "Time Shift", icon: Clock },
];

export const APP_ICON = Captions;
