import {
  Accordion,
  Button,
  CloseButton,
  Group,
  Modal,
  NavLink,
  ScrollArea,
  Stack,
  Text,
  TextInput,
  useMantineColorScheme,
} from "@mantine/core";
import { Search } from "lucide-react";
import { useStore, useSetAtom } from "jotai";
import { RESET } from "jotai/utils";
import { useState, type ComponentType } from "react";
import { controlSizeAtom, textSizeAtom } from "@/state/controlSize";
import { cpsThresholdsAtom } from "@/modules/subtitles/state/cps";
import { hotkeyOverridesAtom } from "@/modules/hotkeys/state/hotkeys";
import {
  navLayoutAtom,
  showAppTitleAtom,
  showToolbarAtom,
  toolbarItemsAtom,
} from "@/state/layout";
import { showKaraokeControlsAtom } from "@/modules/karaoke/state/karaoke";
import { spellCheckAtom } from "@/modules/subtitles/state/spellCheck";
import {
  listColumnsAtom,
  showListFilterAtom,
} from "@/modules/subtitles/state/subtitleList";
import {
  showCharacterCountAtom,
  showCpsAtom,
  showLineFieldsAtom,
  showLongestLineAtom,
} from "@/modules/subtitles/state/subtitleStats";
import {
  autoPlayOnCommitAtom,
  autoScrollAtom,
  rulerDivisionsAtom,
  showSpectrumAtom,
  showWaveformAtom,
} from "@/modules/timeline/state/timelineDisplay";
import { updateCheckEnabledAtom } from "@/modules/update/state/update";
import { dialogAtom } from "@/state/ui";
import {
  SETTINGS_GROUPS,
  SETTINGS_SECTIONS,
  type SettingsSectionId,
} from "@/modules/settings/config/settings";
import { DialogFooter, DialogLayout } from "@/components/DialogLayout";
import { AppearanceSettings } from "./AppearanceSettings";
import { EditorSettings } from "./EditorSettings";
import { ColorSettings } from "./ColorSettings";
import { HotkeySettings } from "./HotkeySettings";
import { KaraokeSettings } from "./KaraokeSettings";
import { SubtitleListSettings } from "./SubtitleListSettings";
import { TimelineSettings } from "./TimelineSettings";
import { UpdateSettings } from "./UpdateSettings";
import { normalize } from "@/utils/text";
import { snapToKeyframesAtom } from "@/modules/media/state/keyframes";
import {
  autosaveEnabledAtom,
  autosaveIntervalAtom,
  defaultVideoZoomAtom,
  defaultMutedAtom,
  defaultVolumeAtom,
  confirmDeleteAtom,
  exportBomAtom,
  exportConfirmOverwriteAtom,
  exportFileNamePatternAtom,
  exportFolderAtom,
  exportLineEndingAtom,
  hardwareDecodingAtom,
  historyLimitAtom,
  inheritActorAtom,
  inheritEffectAtom,
  inheritStyleAtom,
  lineLengthWarningAtom,
  newFileAssVersionAtom,
  newFileOriginalScriptAtom,
  newFilePlayResXAtom,
  newFilePlayResYAtom,
  newFileScaledBorderAndShadowAtom,
  newFileTitleAtom,
  newFileWrapStyleAtom,
  newFileYCbCrMatrixAtom,
  previewHeightLimitAtom,
  resolutionMismatchAtom,
  audioSourceAtom,
  keepAudioTrackAtom,
  followingDurationAtom,
  playheadSelectionAtom,
  leadInAtom,
  leadOutAtom,
  snapDistanceAtom,
  snapFramesAtom,
  snapLinesAtom,
  snapPlayheadAtom,
  spectrumQualityAtom,
  showInactiveLinesAtom,
  seekSelectedLineAtom,
  softBreakTagAtom,
  tagHelpAtom,
  tagHighlightAtom,
  showLineBreakTagsAtom,
  syntaxColorAtoms,
  syntaxUnderlineEndpointsAtom,
  subtitleDurationAtom,
  waveformAppearanceAtom,
  waveformDensityAtom,
  wheelZoomAtom,
} from "@/modules/settings/state/preferences";
import { BackupSettings } from "./BackupSettings";
import { ExportSettings } from "./ExportSettings";
import { TimingSettings } from "./TimingSettings";
import { AdvancedSettings } from "./AdvancedSettings";
import { AssSyntaxSettings } from "./AssSyntaxSettings";
import { VideoSettings } from "./VideoSettings";
import { resetSettings } from "@/modules/settings/utils/settingsFile";

/** The component rendered for each settings section. */
const SECTION_CONTENT: Record<SettingsSectionId, ComponentType> = {
  appearance: AppearanceSettings,
  editor: EditorSettings,
  colors: ColorSettings,
  list: SubtitleListSettings,
  timing: TimingSettings,
  timeline: TimelineSettings,
  video: VideoSettings,
  karaoke: KaraokeSettings,
  hotkeys: HotkeySettings,
  backup: BackupSettings,
  export: ExportSettings,
  advanced: AdvancedSettings,
  syntax: AssSyntaxSettings,
  about: UpdateSettings,
};

/** Groups with the sections whose name, summary or settings match a search. A matching group title shows all its sections. */
const searchGroups = (query: string) => {
  const q = normalize(query);
  return SETTINGS_GROUPS.flatMap((group) => {
    const groupMatch = normalize(group.label).includes(q);
    const sections = SETTINGS_SECTIONS.filter(
      (section) =>
        section.group === group.id &&
        (groupMatch ||
          [section.label, section.description, ...section.settings].some(
            (name) => normalize(name).includes(q),
          )),
    );
    return sections.length > 0 ? [{ ...group, sections }] : [];
  });
};

/** Settings with a searchable sidebar of sections. The content pane scrolls. */
export const SettingsDialog = () => {
  const [sectionId, setSectionId] = useState<SettingsSectionId>("appearance");
  const [query, setQuery] = useState("");
  const [openGroups, setOpenGroups] = useState<string[]>(() =>
    SETTINGS_GROUPS.map((group) => group.id),
  );
  const groups = searchGroups(query);
  const results = groups.flatMap((group) => group.sections);
  // While searching, the open section follows the results so the pane never shows a hidden one.
  const visibleId = results.some((item) => item.id === sectionId)
    ? sectionId
    : (results[0]?.id ?? sectionId);
  const section =
    SETTINGS_SECTIONS.find((item) => item.id === visibleId) ??
    SETTINGS_SECTIONS[0];
  const Content = SECTION_CONTENT[section.id];
  const store = useStore();
  const setDialog = useSetAtom(dialogAtom);
  const { setColorScheme } = useMantineColorScheme();

  // RESET restores each atom's initial value and clears its saved copy.
  const RESETS: Record<SettingsSectionId, () => void> = {
    appearance: () => {
      store.set(controlSizeAtom, RESET);
      store.set(textSizeAtom, RESET);
      setColorScheme("auto");
      store.set(navLayoutAtom, RESET);
      store.set(showAppTitleAtom, RESET);
      store.set(showToolbarAtom, RESET);
      store.set(toolbarItemsAtom, RESET);
    },
    editor: () => {
      store.set(showLineFieldsAtom, RESET);
      store.set(showCharacterCountAtom, RESET);
      store.set(showLongestLineAtom, RESET);
      store.set(showCpsAtom, RESET);
      store.set(cpsThresholdsAtom, RESET);
      store.set(spellCheckAtom, RESET);
      store.set(lineLengthWarningAtom, RESET);
      store.set(softBreakTagAtom, RESET);
      store.set(tagHighlightAtom, RESET);
      store.set(showLineBreakTagsAtom, RESET);
      store.set(tagHelpAtom, RESET);
      store.set(inheritStyleAtom, RESET);
      store.set(inheritActorAtom, RESET);
      store.set(inheritEffectAtom, RESET);
      store.set(confirmDeleteAtom, RESET);
    },
    export: () => {
      store.set(newFileAssVersionAtom, RESET);
      store.set(newFilePlayResXAtom, RESET);
      store.set(newFilePlayResYAtom, RESET);
      store.set(newFileTitleAtom, RESET);
      store.set(newFileOriginalScriptAtom, RESET);
      store.set(newFileWrapStyleAtom, RESET);
      store.set(newFileYCbCrMatrixAtom, RESET);
      store.set(newFileScaledBorderAndShadowAtom, RESET);
      store.set(exportBomAtom, RESET);
      store.set(exportLineEndingAtom, RESET);
      store.set(exportFolderAtom, RESET);
      store.set(exportFileNamePatternAtom, RESET);
      store.set(exportConfirmOverwriteAtom, RESET);
    },
    colors: () => {
      Object.values(syntaxColorAtoms).forEach((atom) => store.set(atom, RESET));
      store.set(syntaxUnderlineEndpointsAtom, RESET);
    },
    list: () => {
      store.set(showListFilterAtom, RESET);
      store.set(listColumnsAtom, RESET);
    },
    timeline: () => {
      store.set(showWaveformAtom, RESET);
      store.set(showSpectrumAtom, RESET);
      store.set(rulerDivisionsAtom, RESET);
      store.set(autoScrollAtom, RESET);
      store.set(autoPlayOnCommitAtom, RESET);
      store.set(wheelZoomAtom, RESET);
      store.set(showInactiveLinesAtom, RESET);
      store.set(waveformAppearanceAtom, RESET);
      store.set(spectrumQualityAtom, RESET);
    },
    backup: () => {
      store.set(autosaveEnabledAtom, RESET);
      store.set(autosaveIntervalAtom, RESET);
    },
    timing: () => {
      store.set(subtitleDurationAtom, RESET);
      store.set(followingDurationAtom, RESET);
      store.set(leadInAtom, RESET);
      store.set(leadOutAtom, RESET);
      store.set(snapDistanceAtom, RESET);
      store.set(snapFramesAtom, RESET);
      store.set(snapLinesAtom, RESET);
      store.set(snapPlayheadAtom, RESET);
      store.set(snapToKeyframesAtom, RESET);
      store.set(playheadSelectionAtom, RESET);
    },
    advanced: () => {
      store.set(historyLimitAtom, RESET);
      store.set(previewHeightLimitAtom, RESET);
      store.set(waveformDensityAtom, RESET);
    },
    video: () => {
      store.set(defaultVideoZoomAtom, RESET);
      store.set(seekSelectedLineAtom, RESET);
      store.set(resolutionMismatchAtom, RESET);
      store.set(audioSourceAtom, RESET);
      store.set(keepAudioTrackAtom, RESET);
      store.set(hardwareDecodingAtom, RESET);
      store.set(defaultVolumeAtom, RESET);
      store.set(defaultMutedAtom, RESET);
    },
    karaoke: () => {
      store.set(showKaraokeControlsAtom, RESET);
    },
    hotkeys: () => {
      store.set(hotkeyOverridesAtom, RESET);
    },
    about: () => {
      store.set(updateCheckEnabledAtom, RESET);
    },
    syntax: () => {},
  };

  const resetAll = () => {
    // Clears every saved setting, then reloads so the atoms start from their defaults.
    resetSettings();
    window.location.reload();
  };

  // Which reset the user has asked for and must confirm; null when no confirm is open.
  const [pendingReset, setPendingReset] = useState<"section" | "all" | null>(
    null,
  );

  const confirmReset = () => {
    if (pendingReset === "section") RESETS[visibleId]();
    if (pendingReset === "all") resetAll();
    setPendingReset(null);
  };

  return (
    <DialogLayout>
      <div className="settings-dialog">
        <nav className="settings-sidebar" aria-label="Settings sections">
          <TextInput
            className="settings-search"
            aria-label="Search settings"
            placeholder="Search settings"
            leftSection={<Search size={16} aria-hidden="true" />}
            rightSection={
              query ? (
                <CloseButton
                  size="sm"
                  aria-label="Clear search"
                  onClick={() => setQuery("")}
                />
              ) : null
            }
            value={query}
            onChange={(e) => setQuery(e.currentTarget.value)}
            data-autofocus
          />
          <ScrollArea type="auto" scrollbars="y">
            <div className="settings-sidebar-inner">
              <Accordion
                multiple
                chevronSize={14}
                // A search opens every matching group so no result is hidden.
                value={
                  query.trim() ? groups.map((group) => group.id) : openGroups
                }
                onChange={(value) => {
                  if (!query.trim()) setOpenGroups(value);
                }}
              >
                {groups.map((group) => (
                  <Accordion.Item key={group.id} value={group.id}>
                    <Accordion.Control>{group.label}</Accordion.Control>
                    <Accordion.Panel>
                      <div className="settings-sidebar-group">
                        {group.sections.map((item) => {
                          const Icon = item.icon;
                          return (
                            <NavLink
                              key={item.id}
                              component="button"
                              type="button"
                              label={item.label}
                              leftSection={
                                <Icon size={16} aria-hidden="true" />
                              }
                              active={item.id === visibleId}
                              onClick={() => setSectionId(item.id)}
                            />
                          );
                        })}
                      </div>
                    </Accordion.Panel>
                  </Accordion.Item>
                ))}
              </Accordion>
              {groups.length === 0 && (
                <Text size="sm" c="dimmed" p="xs">
                  No settings match “{query.trim()}”.
                </Text>
              )}
            </div>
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
        {!section.readOnly && (
          <Button.Group>
            <Button
              variant="default"
              onClick={() => setPendingReset("section")}
            >
              Reset section
            </Button>
            <Button variant="default" onClick={() => setPendingReset("all")}>
              Reset all
            </Button>
          </Button.Group>
        )}
        {section.readOnly && <span />}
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
