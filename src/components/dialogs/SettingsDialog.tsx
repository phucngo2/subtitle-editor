import { Button, NavLink, ScrollArea, Stack, Text } from "@mantine/core";
import { useAtomValue } from "jotai";
import {
  AudioWaveform,
  Captions,
  Keyboard,
  Palette,
  type LucideIcon,
} from "lucide-react";
import { useState, type ComponentType } from "react";
import packageJson from "../../../package.json";
import {
  latestVersionAtom,
  updateAvailableAtom,
  updateInstallAtom,
} from "../../state/update";
import { notify } from "../../utils/notify";
import { GeneralSettings } from "./settings/GeneralSettings";
import { HotkeySettings } from "./settings/HotkeySettings";
import { SubtitleSettings } from "./settings/SubtitleSettings";
import { TimelineSettings } from "./settings/TimelineSettings";

type SectionId = "general" | "subtitles" | "timeline" | "hotkeys";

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
    description: "Theme and updates",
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
];

/** Settings with a sidebar of sections. The content pane scrolls, and the sidebar keeps the version at its foot. */
export const SettingsDialog = () => {
  const [sectionId, setSectionId] = useState<SectionId>("general");
  const section = SECTIONS.find((item) => item.id === sectionId) ?? SECTIONS[0];
  const { Content } = section;
  const latestVersion = useAtomValue(latestVersionAtom);
  const hasUpdate = useAtomValue(updateAvailableAtom);
  const installer = useAtomValue(updateInstallAtom);
  const [installing, setInstalling] = useState(false);

  const installUpdate = async () => {
    if (!installer) return;
    setInstalling(true);
    try {
      await installer.install();
    } catch {
      notify("Update failed. Please try again later.");
      setInstalling(false);
    }
  };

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
        <Stack gap={2} mt="auto" ta="center">
          <Text size="sm" c="dimmed">
            Version {packageJson.version}
          </Text>
          {latestVersion && (
            <Text
              size="sm"
              c={hasUpdate ? "red" : "dimmed"}
              fw={hasUpdate ? 600 : undefined}
            >
              {hasUpdate
                ? `Latest ${latestVersion} available`
                : `Latest ${latestVersion}`}
            </Text>
          )}
          {hasUpdate && installer && (
            <Button
              size="xs"
              mt={4}
              loading={installing}
              onClick={installUpdate}
            >
              Install update
            </Button>
          )}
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
