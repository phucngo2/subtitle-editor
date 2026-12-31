import {
  Braces,
  Camera,
  Captions,
  Clapperboard,
  Clock,
  Layers,
  MoveRight,
  FileText,
  Film,
  Info,
  LocateFixed,
  KeyRound,
  Languages,
  ListFilter,
  Package,
  Palette,
  Pipette,
  Replace,
  Rows3,
  Scaling,
  Settings,
  Sparkles,
  StretchHorizontal,
  Tags,
  Timer,
  Type,
  Wand2,
  type LucideIcon,
} from "lucide-react";
import type { HotkeyId } from "@/modules/hotkeys/config/hotkeys";

export type DialogId =
  | "styles"
  | "settings"
  | "find"
  | "shift"
  | "lead"
  | "postProcess"
  | "colorPicker"
  | "resample"
  | "macros"
  | "exportText"
  | "gaps"
  | "selectStyle"
  | "advancedSelect"
  | "tags"
  | "scriptProperties"
  | "mediaProperties"
  | "keyframes"
  | "frameTimes"
  | "snapshotAudio"
  | "goTo"
  | "translation"
  | "fontsCheck"
  | "fontCollector"
  | "dummyVideo"
  | "karaokeEffects"
  | "karaokeBulk"
  | "kanjiTimer"
  | "stylingAssistant"
  | "effects";

export type DialogItem = {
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

/** A labelled menu section; sections are separated by a divider. */
export type MenuGroup = { label: string; items: DialogItem[] };

/** Edit menu sections. */
export const EDIT_GROUPS: MenuGroup[] = [
  {
    label: "Text",
    items: [
      {
        id: "find",
        label: "Find & Replace",
        icon: Replace,
        hotkey: "edit.find",
      },
      { id: "selectStyle", label: "Select by Style", icon: ListFilter },
      { id: "advancedSelect", label: "Advanced Select", icon: ListFilter },
      { id: "tags", label: "Tag Editor", icon: Tags },
      {
        id: "translation",
        label: "Translation Assistant",
        icon: Languages,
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
      { id: "gaps", label: "Insert / Remove Gaps", icon: Rows3 },
      { id: "postProcess", label: "Timing Post-Processor", icon: Wand2 },
    ],
  },
  {
    label: "Karaoke",
    items: [
      { id: "karaokeBulk", label: "Split / Remove Karaoke", icon: Layers },
      { id: "karaokeEffects", label: "Karaoke Effects", icon: Sparkles },
      { id: "kanjiTimer", label: "Kanji Timer", icon: Timer },
    ],
  },
];

export const EDIT_ITEMS: DialogItem[] = EDIT_GROUPS.flatMap(
  (group) => group.items,
);

/** Tools menu sections. */
export const TOOL_GROUPS: MenuGroup[] = [
  {
    label: "Navigate",
    items: [
      {
        id: "goTo",
        label: "Go to Line or Time",
        icon: LocateFixed,
        hotkey: "nav.goTo",
      },
    ],
  },
  {
    label: "Script",
    items: [
      { id: "effects", label: "Line Effects", icon: MoveRight },
      { id: "stylingAssistant", label: "Styling Assistant", icon: Palette },
      { id: "resample", label: "Resolution Resampler", icon: Scaling },
      { id: "fontsCheck", label: "Fonts Checker", icon: Type },
      { id: "fontCollector", label: "Font Collector", icon: Package },
    ],
  },
  {
    label: "Video",
    items: [{ id: "colorPicker", label: "Color Picker", icon: Pipette }],
  },
  {
    label: "Automation",
    items: [{ id: "macros", label: "Macros", icon: Braces }],
  },
];

export const TOOL_ITEMS: DialogItem[] = TOOL_GROUPS.flatMap(
  (group) => group.items,
);

/** Dialogs opened from the File menu. They appear in the modal title only. */
export const FILE_ITEMS: DialogItem[] = [
  { id: "exportText", label: "Export Text", icon: FileText },
  {
    id: "scriptProperties",
    label: "Script Properties",
    icon: Info,
  },
  {
    id: "mediaProperties",
    label: "Media Properties",
    icon: Film,
  },
  { id: "keyframes", label: "Keyframes", icon: KeyRound },
  { id: "frameTimes", label: "Frame Times", icon: Clock },
  { id: "snapshotAudio", label: "Snapshot & Audio", icon: Camera },
  { id: "dummyVideo", label: "Open Dummy Video", icon: Clapperboard },
];

export const APP_ICON = Captions;
