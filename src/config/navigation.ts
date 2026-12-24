import {
  Captions,
  Files,
  Palette,
  Settings,
  type LucideIcon,
} from "lucide-react";

export type DialogId = "file" | "styles" | "settings";

export const NAV_ITEMS: { id: DialogId; label: string; icon: LucideIcon }[] = [
  { id: "file", label: "File", icon: Files },
  { id: "styles", label: "Styles", icon: Palette },
  { id: "settings", label: "Settings", icon: Settings },
];

export const APP_ICON = Captions;
