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
import { useState } from "react";
import { Copy, Plus, Redo2, Save, Trash2, Undo2, X } from "lucide-react";
import { IconButton } from "../IconButton";
import {
  canRedoAtom,
  canUndoAtom,
  redoAtom,
  scriptAtom,
  undoAtom,
} from "../../state/script";
import type { AssStyle } from "../../utils/ass/types";
import {
  createStyle,
  deleteStyle,
  saveStyle,
  uniqueStyleName,
} from "../../utils/ass/styles";
import { StyleForm, STYLE_FORM_ID } from "./StyleForm";
import { StylePreview } from "./StylePreview";

export const StylesDialog = () => {
  const [script, setScript] = useAtom(scriptAtom);
  const canUndo = useAtomValue(canUndoAtom);
  const canRedo = useAtomValue(canRedoAtom);
  const undo = useSetAtom(undoAtom);
  const redo = useSetAtom(redoAtom);
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [pending, setPending] = useState<AssStyle | null>(null);
  const [replacement, setReplacement] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [formRevision, setFormRevision] = useState(0);
  const [previewStyle, setPreviewStyle] = useState<AssStyle | null>(null);
  const selected =
    script.styles.find((style) => style.Name === selectedName) ??
    script.styles[0];
  const usage = script.events.filter(
    (event) => event.style === selected?.Name,
  ).length;
  const formStyle =
    pending ??
    (selected ? { ...createStyle(selected.Name), ...selected } : null);

  const remove = () => {
    if (!selected) return;
    try {
      setScript(deleteStyle(script, selected.Name, replacement));
      setSelectedName(null);
      setReplacement(null);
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
          setReplacement(null);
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
        <div className="styles-dialog-sidebar">
          {styleControls}
          {previewStyle && <StylePreview style={previewStyle} />}
        </div>
        <ScrollArea className="styles-dialog-body" type="auto" scrollbars="y">
          <Stack gap="md" className="styles-dialog-form">
            {error && (
              <Alert color="red" role="alert">
                {error}
              </Alert>
            )}
            {selected && !pending && usage > 0 && script.styles.length > 1 && (
              <Group align="end">
                <Select
                  label="Replacement when deleting"
                  placeholder="Choose a style"
                  data={script.styles
                    .filter((style) => style.Name !== selected.Name)
                    .map((style) => style.Name)}
                  value={replacement}
                  onChange={setReplacement}
                />
              </Group>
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
                fontFamilies={script.styles.map((style) => style.Fontname)}
                onDraftChange={setPreviewStyle}
                onSave={(draft) => {
                  setScript(
                    saveStyle(script, pending ? null : selected.Name, draft),
                  );
                  setSelectedName(draft.Name.trim());
                  setPending(null);
                  setError(null);
                }}
              />
            )}
          </Stack>
        </ScrollArea>
      </div>
      <Group
        className="styles-dialog-footer"
        justify="space-between"
        wrap="nowrap"
      >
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
            leftSection={<X size={16} aria-hidden="true" />}
            disabled={!formStyle}
            onClick={cancelEdit}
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
