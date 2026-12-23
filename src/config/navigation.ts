export type ScreenId = "home" | "file" | "styles" | "settings";

export const SCREENS: { id: ScreenId; label: string }[] = [
  { id: "home", label: "Editor" },
  { id: "file", label: "File" },
  { id: "styles", label: "Styles" },
  { id: "settings", label: "Settings" },
];
