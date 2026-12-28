import {
  Button,
  Group,
  Modal,
  NavLink,
  ScrollArea,
  Stack,
  Text,
  useMantineColorScheme,
} from "@mantine/core";
import {
  AudioWaveform,
  Captions,
  Download,
  Keyboard,
  Palette,
  type LucideIcon,
} from "lucide-react";
import { useStore, useSetAtom } from "jotai";
import { RESET } from "jotai/utils";
import { useState, type ComponentType } from "react";
import { controlSizeAtom, textSizeAtom } from "../../state/controlSize";
import { cpsThresholdsAtom } from "../../state/cps";
import { hotkeyOverridesAtom } from "../../state/hotkeys";
import { showKaraokeControlsAtom } from "../../state/karaoke";
import { spellCheckAtom } from "../../state/spellCheck";
import { listColumnsAtom } from "../../state/subtitleList";
import {
  showCharacterCountAtom,
  showCpsAtom,
  showLineFieldsAtom,
  showLongestLineAtom,
} from "../../state/subtitleStats";
import {
  autoPlayOnCommitAtom,
  autoScrollAtom,
  rulerDivisionsAtom,
  showSpectrumAtom,
  showWaveformAtom,
} from "../../state/timelineDisplay";
import { updateCheckEnabledAtom } from "../../state/update";
import { dialogAtom } from "../../state/ui";
import { DialogFooter, DialogLayout } from "./DialogLayout";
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
    description: "Reading speed, spell check and list columns",
    icon: Captions,
    Content: SubtitleSettings,
  },
  {
    id: "timeline",
    label: "Timeline",
    description: "Waveform, ruler, timing and karaoke",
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
  const store = useStore();
  const setDialog = useSetAtom(dialogAtom);
  const { setColorScheme } = useMantineColorScheme();

  // RESET restores each atom's initial value and clears its saved copy.
  const RESETS: Record<SectionId, () => void> = {
    preferences: () => {
      store.set(controlSizeAtom, RESET);
      store.set(textSizeAtom, RESET);
      setColorScheme("auto");
    },
    subtitles: () => {
      store.set(cpsThresholdsAtom, RESET);
      store.set(showCharacterCountAtom, RESET);
      store.set(showLongestLineAtom, RESET);
      store.set(showCpsAtom, RESET);
      store.set(showLineFieldsAtom, RESET);
      store.set(spellCheckAtom, RESET);
      store.set(listColumnsAtom, RESET);
    },
    timeline: () => {
      store.set(showWaveformAtom, RESET);
      store.set(showSpectrumAtom, RESET);
      store.set(rulerDivisionsAtom, RESET);
      store.set(autoScrollAtom, RESET);
      store.set(autoPlayOnCommitAtom, RESET);
      store.set(showKaraokeControlsAtom, RESET);
    },
    hotkeys: () => {
      store.set(hotkeyOverridesAtom, RESET);
    },
    updates: () => {
      store.set(updateCheckEnabledAtom, RESET);
    },
  };

  const resetAll = () => {
    for (const reset of Object.values(RESETS)) reset();
  };

  // Which reset the user has asked for and must confirm; null when no confirm is open.
  const [pendingReset, setPendingReset] = useState<"section" | "all" | null>(
    null,
  );

  const confirmReset = () => {
    if (pendingReset === "section") RESETS[sectionId]();
    if (pendingReset === "all") resetAll();
    setPendingReset(null);
  };

  return (
    <DialogLayout>
      <div className="settings-dialog">
        <nav className="settings-sidebar" aria-label="Settings sections">
          <ScrollArea type="auto" scrollbars="y">
            <Stack gap={4} className="settings-sidebar-inner">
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
          </ScrollArea>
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
      <DialogFooter justify="space-between">
        <Button.Group>
          <Button variant="default" onClick={() => setPendingReset("section")}>
            Reset section
          </Button>
          <Button variant="default" onClick={() => setPendingReset("all")}>
            Reset all
          </Button>
        </Button.Group>
        <Button variant="default" onClick={() => setDialog(null)}>
          Cancel
        </Button>
      </DialogFooter>
      <Modal
        opened={pendingReset !== null}
        onClose={() => setPendingReset(null)}
        title="Reset settings?"
        size="sm"
        centered
        zIndex={1000}
      >
        <Stack gap="md">
          <Text size="sm">
            {pendingReset === "section"
              ? `This resets the ${section.label} settings to their defaults.`
              : "This resets every setting to its default, including hotkeys."}
          </Text>
          <Group justify="flex-end" gap="xs">
            <Button variant="default" onClick={() => setPendingReset(null)}>
              Cancel
            </Button>
            <Button color="red" onClick={confirmReset}>
              Reset
            </Button>
          </Group>
        </Stack>
      </Modal>
    </DialogLayout>
  );
};
