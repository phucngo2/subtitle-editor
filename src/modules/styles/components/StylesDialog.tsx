import {
  Alert,
  Button,
  Group,
  ScrollArea,
  Select,
  Stack,
  Text,
} from "@mantine/core";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { useCallback, useMemo, useState } from "react";
import {
  Copy,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { IconButton } from "@/components/IconButton";
import {
  canRedoAtom,
  canUndoAtom,
  redoAtom,
  scriptAtom,
  undoAtom,
} from "@/modules/ass/state/script";
import { dialogAtom } from "@/state/ui";
import type { AssStyle } from "@/modules/ass/utils/types";
import {
  createStyle,
  deleteStyle,
  saveStyle,
  uniqueStyleName,
} from "@/modules/styles/utils/styles";
import { StyleForm, STYLE_FORM_ID } from "./StyleForm";
import { StylePreview } from "./StylePreview";

export const StylesDialog = () => {
  const [script, setScript] = useAtom(scriptAtom);
  const canUndo = useAtomValue(canUndoAtom);
  const canRedo = useAtomValue(canRedoAtom);
  const undo = useSetAtom(undoAtom);
  const redo = useSetAtom(redoAtom);
  const setDialog = useSetAtom(dialogAtom);
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [pending, setPending] = useState<AssStyle | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [formRevision, setFormRevision] = useState(0);
  const [previewStyle, setPreviewStyle] = useState<AssStyle | null>(null);
  const selected =
    script.styles.find((style) => style.Name === selectedName) ??
    script.styles[0];
  const usage = script.events.filter(
    (event) => event.style === selected?.Name,
  ).length;
  const formStyle = useMemo(
    () =>
      pending ??
      (selected ? { ...createStyle(selected.Name), ...selected } : null),
    [pending, selected],
  );
  const fontFamilies = useMemo(
    () => script.styles.map((style) => style.Fontname),
    [script.styles],
  );
  const saveDraft = useCallback(
    (draft: AssStyle) => {
      setScript(saveStyle(script, pending ? null : selected.Name, draft));
      setSelectedName(draft.Name.trim());
      setPending(null);
      setError(null);
    },
    [script, pending, selected, setScript],
  );

  const remove = () => {
    if (!selected) return;
    try {
      setScript(deleteStyle(script, selected.Name));
      setSelectedName(null);
      setError(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  };

  const cancelEdit = () => {
    setPending(null);
    setFormRevision((value) => value + 1);
    setError(null);
  };

  const resetForm = () => {
    setFormRevision((value) => value + 1);
    setError(null);
  };

  const closeDialog = () => {
    cancelEdit();
    setDialog(null);
  };

  const styleControls = (
    <Stack gap={2}>
      <Select
        label="Style Presets"
        data={script.styles.map((style) => style.Name)}
        value={selected?.Name ?? null}
        allowDeselect={false}
        onChange={(value) => {
          setSelectedName(value);
          setPending(null);
          setError(null);
        }}
      />
      {selected && !pending && (
        <Text size="xs">Used by {usage} subtitle(s).</Text>
      )}
      <Group gap="xs" mt="xs" wrap="nowrap">
        <IconButton
          label="New style"
          icon={Plus}
          onClick={() =>
            setPending(createStyle(uniqueStyleName(script.styles)))
          }
        />
        <IconButton
          label="Duplicate style"
          icon={Copy}
          disabled={!selected}
          onClick={() => {
            if (selected)
              setPending({
                ...createStyle(selected.Name),
                ...selected,
                Name: uniqueStyleName(script.styles, `${selected.Name} copy`),
              });
          }}
        />
        {selected && !pending && (
          <IconButton
            label="Delete style"
            icon={Trash2}
            variant="filled"
            color="red"
            disabled={script.styles.length < 2}
            onClick={remove}
          />
        )}
      </Group>
    </Stack>
  );

  return (
    <div className="styles-dialog">
      <div className="styles-dialog-main">
        <ScrollArea
          className="styles-dialog-sidebar"
          type="auto"
          scrollbars="y"
        >
          <Stack gap="md" className="styles-dialog-sidebar-inner">
            {styleControls}
            {previewStyle && <StylePreview style={previewStyle} />}
          </Stack>
        </ScrollArea>
        <ScrollArea className="styles-dialog-body" type="auto" scrollbars="y">
          <Stack gap="md" className="styles-dialog-form">
            {error && (
              <Alert color="red" role="alert">
                {error}
              </Alert>
            )}
            {formStyle && (
              <StyleForm
                key={JSON.stringify([
                  formRevision,
                  pending !== null,
                  selected?.Name,
                  formStyle,
                ])}
                initial={formStyle}
                fontFamilies={fontFamilies}
                onDraftChange={setPreviewStyle}
                onSave={saveDraft}
              />
            )}
          </Stack>
        </ScrollArea>
      </div>
      <Group className="dialog-footer" justify="space-between" wrap="nowrap">
        <Group gap="xs">
          <Button
            variant="default"
            leftSection={<Undo2 size={16} aria-hidden="true" />}
            disabled={!canUndo}
            onClick={() => undo()}
          >
            Undo
          </Button>
          <Button
            variant="default"
            leftSection={<Redo2 size={16} aria-hidden="true" />}
            disabled={!canRedo}
            onClick={() => redo()}
          >
            Redo
          </Button>
        </Group>
        <Group gap="xs">
          <Button
            variant="default"
            leftSection={<RotateCcw size={16} aria-hidden="true" />}
            disabled={!formStyle}
            onClick={resetForm}
          >
            Reset form
          </Button>
          <Button
            variant="default"
            leftSection={<X size={16} aria-hidden="true" />}
            onClick={closeDialog}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form={STYLE_FORM_ID}
            leftSection={<Save size={16} aria-hidden="true" />}
            disabled={!formStyle}
          >
            Apply
          </Button>
        </Group>
      </Group>
    </div>
  );
};
