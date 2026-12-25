import { NavLink, ScrollArea, Stack, Text } from "@mantine/core";
import { Captions, Keyboard, Palette, type LucideIcon } from "lucide-react";
import { useState, type ComponentType } from "react";
import packageJson from "../../../package.json";
import { CpsSettings } from "./settings/CpsSettings";
import { GeneralSettings } from "./settings/GeneralSettings";
import { HotkeySettings } from "./settings/HotkeySettings";

type SectionId = "general" | "subtitles" | "hotkeys";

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
    id: "general",
    label: "General",
    description: "Theme and display",
    icon: Palette,
    Content: GeneralSettings,
  },
  {
    id: "subtitles",
    label: "Subtitles",
    description: "Reading speed warnings",
    icon: Captions,
    Content: CpsSettings,
  },
  {
    id: "hotkeys",
    label: "Hotkeys",
    description: "Keyboard shortcuts for the editor",
    icon: Keyboard,
    Content: HotkeySettings,
  },
];

/** Settings with a sidebar of sections. The content pane scrolls, and the sidebar keeps the version at its foot. */
export const SettingsDialog = () => {
  const [sectionId, setSectionId] = useState<SectionId>("general");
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
        <Text size="sm" c="dimmed" ta="center" mt="auto">
          Version {packageJson.version}
        </Text>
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
