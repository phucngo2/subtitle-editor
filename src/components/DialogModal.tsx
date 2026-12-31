import { Group, Modal } from "@mantine/core";
import { useAtom, useAtomValue } from "jotai";
import { useState, type ReactNode } from "react";
import {
  EDIT_ITEMS,
  FILE_ITEMS,
  NAV_ITEMS,
  TOOL_ITEMS,
  type DialogId,
} from "@/config/navigation";
import { useDraggableModal } from "@/hooks/useDraggableModal";
import { hotkeyCapturingAtom } from "@/modules/hotkeys/state/hotkeys";
import { dialogAtom } from "@/state/ui";
import { FindReplaceDialog } from "@/modules/tools/components/FindReplaceDialog";
import { ExportTextDialog } from "@/modules/ass/components/ExportTextDialog";
import { ShiftTimesDialog } from "@/modules/tools/components/ShiftTimesDialog";
import { ColorPickerDialog } from "@/modules/typesetting/components/ColorPickerDialog";
import { LeadInOutDialog } from "@/modules/tools/components/LeadInOutDialog";
import { TimingPostProcessDialog } from "@/modules/tools/components/TimingPostProcessDialog";
import { ResampleDialog } from "@/modules/tools/components/ResampleDialog";
import { MacrosDialog } from "@/modules/automation/components/MacrosDialog";
import { GapDialog } from "@/modules/tools/components/GapDialog";
import { SelectByStyleDialog } from "@/modules/tools/components/SelectByStyleDialog";
import { AdvancedSelectDialog } from "@/modules/tools/components/AdvancedSelectDialog";
import { TagEditorDialog } from "@/modules/tools/components/TagEditorDialog";
import { MediaPropertiesDialog } from "@/modules/media/components/MediaPropertiesDialog";
import { ScriptPropertiesDialog } from "@/modules/ass/components/ScriptPropertiesDialog";
import { FrameTimesDialog } from "@/modules/media/components/FrameTimesDialog";
import { KeyframesDialog } from "@/modules/media/components/KeyframesDialog";
import { SnapshotAudioDialog } from "@/modules/media/components/SnapshotAudioDialog";
import { GoToDialog } from "@/modules/tools/components/GoToDialog";
import { TranslationAssistantDialog } from "@/modules/tools/components/TranslationAssistantDialog";
import { FontsCheckerDialog } from "@/modules/styles/components/FontsCheckerDialog";
import { FontCollectorDialog } from "@/modules/styles/components/FontCollectorDialog";
import { DummyVideoDialog } from "@/modules/media/components/DummyVideoDialog";
import { KaraokeEffectsDialog } from "@/modules/karaoke/components/KaraokeEffectsDialog";
import { KaraokeBulkDialog } from "@/modules/karaoke/components/KaraokeBulkDialog";
import { KanjiTimerDialog } from "@/modules/karaoke/components/KanjiTimerDialog";
import { StylingAssistantDialog } from "@/modules/styles/components/StylingAssistantDialog";
import { EffectsDialog } from "@/modules/effects/components/EffectsDialog";
import { StylesDialog } from "@/modules/styles/components/StylesDialog";
import { SettingsDialog } from "@/modules/settings/components/SettingsDialog";

const WIDE_DIALOGS: DialogId[] = ["styles", "settings"];

const DIALOG_CONTENT: Record<DialogId, ReactNode> = {
  styles: <StylesDialog />,
  settings: <SettingsDialog />,
  find: <FindReplaceDialog />,
  shift: <ShiftTimesDialog />,
  lead: <LeadInOutDialog />,
  postProcess: <TimingPostProcessDialog />,
  colorPicker: <ColorPickerDialog />,
  resample: <ResampleDialog />,
  macros: <MacrosDialog />,
  exportText: <ExportTextDialog />,
  gaps: <GapDialog />,
  selectStyle: <SelectByStyleDialog />,
  advancedSelect: <AdvancedSelectDialog />,
  tags: <TagEditorDialog />,
  scriptProperties: <ScriptPropertiesDialog />,
  mediaProperties: <MediaPropertiesDialog />,
  keyframes: <KeyframesDialog />,
  frameTimes: <FrameTimesDialog />,
  snapshotAudio: <SnapshotAudioDialog />,
  goTo: <GoToDialog />,
  translation: <TranslationAssistantDialog />,
  fontsCheck: <FontsCheckerDialog />,
  fontCollector: <FontCollectorDialog />,
  dummyVideo: <DummyVideoDialog />,
  karaokeEffects: <KaraokeEffectsDialog />,
  karaokeBulk: <KaraokeBulkDialog />,
  kanjiTimer: <KanjiTimerDialog />,
  stylingAssistant: <StylingAssistantDialog />,
  effects: <EffectsDialog />,
};

const ALL_ITEMS = [...NAV_ITEMS, ...EDIT_ITEMS, ...TOOL_ITEMS, ...FILE_ITEMS];

export const DialogModal = () => {
  const [dialog, setDialog] = useAtom(dialogAtom);
  const isCapturingHotkey = useAtomValue(hotkeyCapturingAtom);
  // Keeps the last opened dialog rendered while the modal animates closed, so its content doesn't shrink or vanish.
  const [shownDialog, setShownDialog] = useState<DialogId | null>(null);
  if (dialog && dialog !== shownDialog) setShownDialog(dialog);
  const drag = useDraggableModal(dialog !== null);

  const activeItem = shownDialog
    ? ALL_ITEMS.find((item) => item.id === shownDialog)
    : undefined;
  const ActiveIcon = activeItem?.icon;
  const title = activeItem && ActiveIcon && (
    <Group component="span" gap="xs" wrap="nowrap">
      <ActiveIcon size={18} aria-hidden="true" />
      {activeItem.label}
    </Group>
  );

  return (
    <Modal.Root
      opened={dialog !== null}
      onClose={() => setDialog(null)}
      closeOnEscape={!isCapturingHotkey}
      size={shownDialog && WIDE_DIALOGS.includes(shownDialog) ? "xl" : "lg"}
      padding="sm"
      centered
      styles={{
        header: {
          borderBottom: "1px solid var(--mantine-color-default-border)",
          // Equal padding on all sides, so the header matches the body and footer gaps.
          minHeight: "auto",
          paddingInlineEnd: "var(--mb-padding)",
        },
        // Dialog text is smaller than the app default so dialogs fit the compact control size.
        title: { fontSize: "var(--mantine-font-size-md)" },
      }}
    >
      <Modal.Overlay />
      {/* Mantine applies `style` to both the wrapper and the content, so the offset goes on the content only. */}
      <Modal.Content
        ref={drag.contentRef}
        styles={{ content: drag.contentStyle }}
      >
        <Modal.Header {...drag.headerProps}>
          <Modal.Title>{title}</Modal.Title>
          <Modal.CloseButton aria-label="Close dialog" />
        </Modal.Header>
        {/* No padding here: each dialog's content scrolls edge to edge and its footer spans the full width. */}
        <Modal.Body
          style={{
            padding: 0,
            // Text without an explicit size inherits this, so dialog body text uses the small size.
            "--text-fz": "var(--mantine-font-size-sm)",
          }}
        >
          {shownDialog && DIALOG_CONTENT[shownDialog]}
        </Modal.Body>
      </Modal.Content>
    </Modal.Root>
  );
};
