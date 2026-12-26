import { NavLink, ScrollArea, Stack, Text } from "@mantine/core";
import {
  AudioWaveform,
  Captions,
  Download,
  Keyboard,
  Palette,
  type LucideIcon,
} from "lucide-react";
import { useState, type ComponentType } from "react";
import { GeneralSettings } from "./settings/GeneralSettings";
import { HotkeySettings } from "./settings/HotkeySettings";
import { SubtitleSettings } from "./settings/SubtitleSettings";
import { TimelineSettings } from "./settings/TimelineSettings";
import { UpdateSettings } from "./settings/UpdateSettings";

type SectionId =
  "preferences" | "subtitles" | "timeline" | "hotkeys" | "updates";

type SettingsSection = {
  id: SectionId;
  label: string;
  description: string;
  icon: LucideIcon;
  Content: ComponentType;
};

/** Add new settings as a section here. It appears in the sidebar in this order. */
const SECTIONS: SettingsSection[] = [
  {
    id: "preferences",
    label: "Preferences",
    description: "Theme and appearance",
    icon: Palette,
    Content: GeneralSettings,
  },
  {
    id: "subtitles",
    label: "Subtitles",
    description: "Reading speed and spell check",
    icon: Captions,
    Content: SubtitleSettings,
  },
  {
    id: "timeline",
    label: "Timeline",
    description: "Waveform, spectrum and ruler",
    icon: AudioWaveform,
    Content: TimelineSettings,
  },
  {
    id: "hotkeys",
    label: "Hotkeys",
    description: "Keyboard shortcuts for the editor",
    icon: Keyboard,
    Content: HotkeySettings,
  },
  {
    id: "updates",
    label: "Updates",
    description: "Version and release checks",
    icon: Download,
    Content: UpdateSettings,
  },
];

/** Settings with a sidebar of sections. The content pane scrolls. */
export const SettingsDialog = () => {
  const [sectionId, setSectionId] = useState<SectionId>("preferences");
  const section = SECTIONS.find((item) => item.id === sectionId) ?? SECTIONS[0];
  const { Content } = section;

  return (
    <div className="settings-dialog">
      <nav className="settings-sidebar" aria-label="Settings sections">
        <Stack gap={4}>
          {SECTIONS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.id}
                label={item.label}
                description={item.description}
                leftSection={<Icon size={18} aria-hidden="true" />}
                active={item.id === sectionId}
                onClick={() => setSectionId(item.id)}
              />
            );
          })}
        </Stack>
      </nav>
      <ScrollArea className="settings-content" type="auto" scrollbars="y">
        <Stack gap="md" className="settings-content-inner">
          <div>
            <Text fw={600} size="lg">
              {section.label}
            </Text>
            <Text size="sm" c="dimmed">
              {section.description}
            </Text>
          </div>
          <Content />
        </Stack>
      </ScrollArea>
    </div>
  );
};
