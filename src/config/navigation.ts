import {
  Captions,
  Clock,
  FileText,
  Palette,
  Pipette,
  Replace,
  Scaling,
  Settings,
  StretchHorizontal,
  Wand2,
  type LucideIcon,
} from "lucide-react";
import type { HotkeyId } from "./hotkeys";

export type DialogId =
  | "styles"
  | "settings"
  | "find"
  | "shift"
  | "lead"
  | "postProcess"
  | "colorPicker"
  | "resample"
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

/** Edit menu sections, shown with a label and a divider between them. */
export const EDIT_GROUPS: { label: string; items: DialogItem[] }[] = [
  {
    label: "Text",
    items: [
      {
        id: "find",
        label: "Find & Replace",
        icon: Replace,
        hotkey: "edit.find",
      },
    ],
  },
  {
    label: "Timing",
    items: [
      {
        id: "shift",
        label: "Time Shift",
        icon: Clock,
        hotkey: "edit.timeShift",
      },
      {
        id: "lead",
        label: "Lead In / Out",
        icon: StretchHorizontal,
        hotkey: "edit.leadIn",
      },
      { id: "postProcess", label: "Timing Post-Processor", icon: Wand2 },
    ],
  },
  {
    label: "Tools",
    items: [
      { id: "colorPicker", label: "Color Picker", icon: Pipette },
      { id: "resample", label: "Resolution Resampler", icon: Scaling },
    ],
  },
];

export const EDIT_ITEMS: DialogItem[] = EDIT_GROUPS.flatMap(
  (group) => group.items,
);

/** Dialogs opened from the File menu. They appear in the modal title only. */
export const FILE_ITEMS: DialogItem[] = [
  { id: "exportText", label: "Export Text", icon: FileText },
];

export const APP_ICON = Captions;
