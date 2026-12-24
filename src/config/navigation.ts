import { Captions, Files, Palette, Settings, type LucideIcon } from "lucide-react";

export type ScreenId = "home" | "file" | "styles" | "settings";

export const SCREENS: { id: ScreenId; label: string; icon: LucideIcon }[] = [
  { id: "home", label: "Editor", icon: Captions },
  { id: "file", label: "File", icon: Files },
  { id: "styles", label: "Styles", icon: Palette },
  { id: "settings", label: "Settings", icon: Settings },
];
