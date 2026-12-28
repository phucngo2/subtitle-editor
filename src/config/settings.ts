import {
  AudioWaveform,
  Captions,
  Info,
  Keyboard,
  LayoutPanelTop,
  List,
  MicVocal,
  Monitor,
  Moon,
  Palette,
  Sun,
  type LucideIcon,
} from "lucide-react";
import type { ControlSize } from "../state/controlSize";
/** Option lists shown in the Settings dialog. */

export const CONTROL_SIZE_OPTIONS: { value: ControlSize; label: string }[] = [
  { value: "default", label: "Default" },
  { value: "large", label: "Large" },
];

export type ColorSchemeOption = "light" | "dark" | "auto";

export const THEME_OPTIONS: {
  value: ColorSchemeOption;
  label: string;
  icon: LucideIcon;
}[] = [
  { value: "auto", label: "System", icon: Monitor },
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
];

export type SettingsSectionId =
  | "appearance"
  | "layout"
  | "editor"
  | "list"
  | "timeline"
  | "karaoke"
  | "hotkeys"
  | "about";

export type SettingsSection = {
  id: SettingsSectionId;
  label: string;
  description: string;
  icon: LucideIcon;
  /** Names of the settings in the section, so search can find them. */
  settings: string[];
};

/** Add new settings to a section here. Sections appear in the sidebar in this order. */
export const SETTINGS_SECTIONS: SettingsSection[] = [
  {
    id: "appearance",
    label: "Appearance",
    description: "Theme and sizes",
    icon: Palette,
    settings: [
      "Color scheme",
      "Dark mode",
      "Light mode",
      "Control size",
      "Text size",
    ],
  },
  {
    id: "layout",
    label: "Layout",
    description: "Navigation and control bars",
    icon: LayoutPanelTop,
    settings: [
      "Menu position",
      "App logo and title",
      "Control bar",
      "Toolbar buttons",
    ],
  },
  {
    id: "editor",
    label: "Editor",
    description: "Fields, counts and proofing",
    icon: Captions,
    settings: [
      "Line fields",
      "Layer, actor, effect and margins",
      "Character count",
      "Longest line length (LLL)",
      "Reading speed (CPS)",
      "Reading speed thresholds",
      "Spell check",
    ],
  },
  {
    id: "list",
    label: "Subtitle list",
    description: "Filter and columns",
    icon: List,
    settings: ["Subtitle list filter", "Extra columns"],
  },
  {
    id: "timeline",
    label: "Timeline",
    description: "Waveform and timing",
    icon: AudioWaveform,
    settings: [
      "Waveform",
      "Spectrum",
      "Ruler ticks per label",
      "Auto-scroll",
      "Play line on commit",
    ],
  },
  {
    id: "karaoke",
    label: "Karaoke",
    description: "Karaoke bar",
    icon: MicVocal,
    settings: ["Karaoke controls", "Join, split and tap"],
  },
  {
    id: "hotkeys",
    label: "Hotkeys",
    description: "Keyboard shortcuts",
    icon: Keyboard,
    settings: ["Keyboard shortcuts"],
  },
  {
    id: "about",
    label: "About & updates",
    description: "Version, updates and FFmpeg",
    icon: Info,
    settings: ["Check for updates", "Automatic checks", "Version", "FFmpeg"],
  },
];
