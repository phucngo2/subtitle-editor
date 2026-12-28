import { Group, Modal } from "@mantine/core";
import { useAtom, useAtomValue } from "jotai";
import { useState, type ReactNode } from "react";
import {
  EDIT_ITEMS,
  FILE_ITEMS,
  NAV_ITEMS,
  TOOL_ITEMS,
  type DialogId,
} from "../config/navigation";
import { useDraggableModal } from "../hooks/useDraggableModal";
import { hotkeyCapturingAtom } from "../state/hotkeys";
import { dialogAtom } from "../state/ui";
import { FindReplaceDialog } from "./dialogs/FindReplaceDialog";
import { ExportTextDialog } from "./dialogs/ExportTextDialog";
import { ShiftTimesDialog } from "./dialogs/ShiftTimesDialog";
import { ColorPickerDialog } from "./dialogs/ColorPickerDialog";
import { LeadInOutDialog } from "./dialogs/LeadInOutDialog";
import { TimingPostProcessDialog } from "./dialogs/TimingPostProcessDialog";
import { ResampleDialog } from "./dialogs/ResampleDialog";
import { GapDialog } from "./dialogs/GapDialog";
import { SelectByStyleDialog } from "./dialogs/SelectByStyleDialog";
import { TagEditorDialog } from "./dialogs/TagEditorDialog";
import { ScriptPropertiesDialog } from "./dialogs/ScriptPropertiesDialog";
import { KeyframesDialog } from "./dialogs/KeyframesDialog";
import { GoToDialog } from "./dialogs/GoToDialog";
import { TranslationAssistantDialog } from "./dialogs/TranslationAssistantDialog";
import { FontsCheckerDialog } from "./dialogs/FontsCheckerDialog";
import { DummyVideoDialog } from "./dialogs/DummyVideoDialog";
import { KaraokeEffectsDialog } from "./dialogs/KaraokeEffectsDialog";
import { KaraokeBulkDialog } from "./dialogs/KaraokeBulkDialog";
import { EffectsDialog } from "./dialogs/EffectsDialog";
import { StylesDialog } from "./dialogs/StylesDialog";
import { SettingsDialog } from "./dialogs/SettingsDialog";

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
  exportText: <ExportTextDialog />,
  gaps: <GapDialog />,
  selectStyle: <SelectByStyleDialog />,
  tags: <TagEditorDialog />,
  scriptProperties: <ScriptPropertiesDialog />,
  keyframes: <KeyframesDialog />,
  goTo: <GoToDialog />,
  translation: <TranslationAssistantDialog />,
  fontsCheck: <FontsCheckerDialog />,
  dummyVideo: <DummyVideoDialog />,
  karaokeEffects: <KaraokeEffectsDialog />,
  karaokeBulk: <KaraokeBulkDialog />,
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
          <Modal.CloseButton />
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
