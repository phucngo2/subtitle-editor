import {
  AudioWaveform,
  Archive,
  Brush,
  Captions,
  Info,
  Keyboard,
  LayoutPanelTop,
  List,
  MicVocal,
  Monitor,
  Moon,
  Palette,
  Settings2,
  Sun,
  Timer,
  Video,
  type LucideIcon,
} from "lucide-react";
import type { ControlSize } from "@/state/controlSize";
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
  | "colors"
  | "list"
  | "timeline"
  | "backup"
  | "timing"
  | "advanced"
  | "video"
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
      "Line length warning",
      "Shift+Enter soft break",
      "ASS tag syntax highlighting",
      "Contextual ASS tag help",
    ],
  },
  {
    id: "colors",
    label: "Colors",
    description: "ASS syntax highlight colors",
    icon: Brush,
    settings: [
      "Syntax color per category",
      "Underline spline endpoints",
      "Reset all colors",
    ],
  },
  {
    id: "list",
    label: "Subtitles",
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
      "Waveform appearance",
      "Inactive subtitle blocks",
      "Wheel zoom",
      "Spectrum",
      "Spectrum quality",
      "Ruler ticks per label",
      "Auto-scroll",
      "Play line on commit",
    ],
  },
  {
    id: "backup",
    label: "Backup & recovery",
    description: "Autosave and recovery",
    icon: Archive,
    settings: ["Autosave", "Autosave interval"],
  },
  {
    id: "timing",
    label: "Timing",
    description: "Durations, lead and snapping",
    icon: Timer,
    settings: [
      "New subtitle duration",
      "Following subtitle duration",
      "Default lead in",
      "Default lead out",
      "Snap distance",
      "Video frames",
      "Subtitle edges",
      "Playhead",
      "Keyframes",
    ],
  },
  {
    id: "video",
    label: "Video",
    description: "Playback and display",
    icon: Video,
    settings: [
      "Seek to selected line",
      "Default video zoom",
      "Script and video resolution mismatch",
    ],
  },
  {
    id: "advanced",
    label: "Advanced",
    description: "History and performance",
    icon: Settings2,
    settings: [
      "Undo history limit",
      "Preview resolution limit",
      "Waveform sample density",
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
