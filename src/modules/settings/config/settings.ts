import {
  AudioWaveform,
  Archive,
  Brush,
  Captions,
  Code2,
  FileOutput,
  Info,
  Keyboard,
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
  | "editor"
  | "colors"
  | "list"
  | "timing"
  | "timeline"
  | "video"
  | "karaoke"
  | "hotkeys"
  | "backup"
  | "export"
  | "advanced"
  | "syntax"
  | "about";

export type SettingsGroupId =
  "interface" | "editing" | "media" | "files" | "system";

/** Collapsible sidebar groups, in display order. */
export const SETTINGS_GROUPS: { id: SettingsGroupId; label: string }[] = [
  { id: "interface", label: "Interface" },
  { id: "editing", label: "Editing" },
  { id: "media", label: "Media" },
  { id: "files", label: "Files" },
  { id: "system", label: "System" },
];

export type SettingsSection = {
  id: SettingsSectionId;
  group: SettingsGroupId;
  label: string;
  description: string;
  icon: LucideIcon;
  /** Names of the settings in the section, so search can find them. */
  settings: string[];
  /** Read-only sections have no settings to reset. */
  readOnly?: boolean;
};

/** Add new settings to a section here. Sections appear in their group in this order. */
export const SETTINGS_SECTIONS: SettingsSection[] = [
  {
    id: "appearance",
    group: "interface",
    label: "Appearance",
    description: "Theme, sizes, navigation and control bar",
    icon: Palette,
    settings: [
      "Color scheme",
      "Dark mode",
      "Light mode",
      "Control size",
      "Text size",
      "Menu position",
      "App logo and title",
      "Control bar",
      "Toolbar buttons",
    ],
  },
  {
    id: "editor",
    group: "editing",
    label: "Editor",
    description: "Fields, counts and proofing",
    icon: Captions,
    settings: [
      "Copy style",
      "Copy actor",
      "Copy effect",
      "Follow selected style",
      "New subtitle style",
      "Follow selected actor",
      "New subtitle actor",
      "Follow selected layer",
      "New subtitle layer",
      "Line fields",
      "Layer, actor, effect and margins",
      "Character count",
      "Longest line length (LLL)",
      "Reading speed (CPS)",
      "Reading speed thresholds",
      "Spell check",
      "Line length warning",
      "Show line break tags",
      "Shift+Enter inserts",
      "ASS tag syntax highlighting",
      "Contextual ASS tag help",
      "Confirm before deleting subtitles",
    ],
  },
  {
    id: "colors",
    group: "interface",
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
    group: "editing",
    label: "Subtitles",
    description: "Filter and columns",
    icon: List,
    settings: ["Subtitle list filter", "Extra columns"],
  },
  {
    id: "timing",
    group: "editing",
    label: "Timing",
    description: "Durations, lead and snapping",
    icon: Timer,
    settings: [
      "New subtitle duration",
      "Following subtitle duration",
      "Default lead in",
      "Default lead out",
      "Selection during playback",
      "Pre-roll",
      "Snap distance",
      "Video frames",
      "Subtitle edges",
      "Playhead",
      "Keyframes",
    ],
  },
  {
    id: "timeline",
    group: "media",
    label: "Timeline",
    description: "Waveform and timing",
    icon: AudioWaveform,
    settings: [
      "Waveform",
      "Spectrum",
      "Waveform appearance",
      "Spectrum quality",
      "Inactive subtitle blocks",
      "Ruler ticks per label",
      "Wheel zoom",
      "Auto-scroll",
      "Play line on commit",
    ],
  },
  {
    id: "video",
    group: "media",
    label: "Video",
    description: "Playback and display",
    icon: Video,
    settings: [
      "Seek to selected line",
      "Default video zoom",
      "Default playback volume",
      "Start muted",
      "Script and video resolution mismatch",
      "Hardware-accelerated decoding",
    ],
  },
  {
    id: "karaoke",
    group: "media",
    label: "Karaoke",
    description: "Karaoke bar",
    icon: MicVocal,
    settings: ["Karaoke controls", "Join, split and tap"],
  },
  {
    id: "hotkeys",
    group: "interface",
    label: "Hotkeys",
    description: "Keyboard shortcuts",
    icon: Keyboard,
    settings: ["Keyboard shortcuts"],
  },
  {
    id: "backup",
    group: "files",
    label: "Backup & recovery",
    description: "Autosave and recovery",
    icon: Archive,
    settings: [
      "Autosave",
      "Autosave interval",
      "Export settings",
      "Import settings",
    ],
  },
  {
    id: "export",
    group: "files",
    label: "Export",
    description: "New file defaults, encoding and saving",
    icon: FileOutput,
    settings: [
      "ASS version",
      "PlayResX and PlayResY",
      "Title and original script",
      "YCbCr matrix, wrap style and scale border and shadow",
      "Byte order mark (BOM)",
      "Line endings",
      "Default export folder",
      "File name pattern",
      "Confirm before overwriting",
    ],
  },
  {
    id: "advanced",
    group: "system",
    label: "Advanced",
    description: "History, caches and performance",
    icon: Settings2,
    settings: [
      "Undo history limit",
      "Clear undo history",
      "Clear caches",
      "Preview resolution limit",
      "Waveform sample density",
    ],
  },
  {
    id: "syntax",
    group: "system",
    label: "ASS syntax",
    description: "Supported escapes, override tags and drawing commands",
    icon: Code2,
    readOnly: true,
    settings: ["Line break escapes", "Override tags", "Drawing commands"],
  },
  {
    id: "about",
    group: "system",
    label: "About & updates",
    description: "Version, updates and FFmpeg",
    icon: Info,
    settings: ["Check for updates", "Automatic checks", "Version", "FFmpeg"],
  },
];
