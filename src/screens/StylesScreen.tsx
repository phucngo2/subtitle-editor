import {
  Alert, Button, Checkbox, ColorInput, Group, Paper, Select,
  SimpleGrid, Stack, Text, TextInput, Title,
} from "@mantine/core";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { useState } from "react";
import { NumberField } from "../components/NumberField";
import { FONT_FAMILIES } from "../config/fonts";
import { canRedoAtom, canUndoAtom, redoAtom, scriptAtom, undoAtom } from "../state/script";
import type { AssStyle } from "../utils/ass/types";
import { assColorToHex, createStyle, deleteStyle, hexToAssColor, saveStyle, uniqueStyleName } from "../utils/ass/styles";

const numericFields = [
  { key: "Fontsize", label: "Font size", min: 1, max: 1000 },
  { key: "Outline", label: "Outline width", min: 0, max: 100 },
  { key: "Shadow", label: "Shadow distance", min: 0, max: 100 },
  { key: "ScaleX", label: "Horizontal scale (%)", min: 1, max: 1000 },
  { key: "ScaleY", label: "Vertical scale (%)", min: 1, max: 1000 },
  { key: "Spacing", label: "Letter spacing", min: -100, max: 100 },
  { key: "Angle", label: "Rotation (degrees)", min: -360, max: 360 },
  { key: "MarginL", label: "Left margin", min: 0, max: 10000 },
  { key: "MarginR", label: "Right margin", min: 0, max: 10000 },
  { key: "MarginV", label: "Vertical margin", min: 0, max: 10000 },
  { key: "Encoding", label: "Font encoding", min: 0, max: 255 },
];

const colorFields = [
  { key: "PrimaryColour", label: "Text colour" },
  { key: "SecondaryColour", label: "Secondary / karaoke colour" },
  { key: "OutlineColour", label: "Outline colour" },
  { key: "BackColour", label: "Shadow / box colour" },
];

const alignmentOptions = [
  "Bottom left", "Bottom centre", "Bottom right", "Middle left", "Middle centre",
  "Middle right", "Top left", "Top centre", "Top right",
].map((label, index) => ({ value: String(index + 1), label }));

type StyleFormProps = {
  initial: AssStyle;
  fontFamilies: string[];
  onSave: (style: AssStyle) => void;
  onCancel: () => void;
};

const StyleForm = ({ initial, fontFamilies, onSave, onCancel }: StyleFormProps) => {
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const update = (key: string, value: string) => setDraft((previous) => ({ ...previous, [key]: value }));
  const submit = () => {
    try {
      if (!draft.Fontname?.trim()) throw new Error("Enter a font family.");
      for (const field of numericFields) {
        const value = Number(draft[field.key]);
        if (!draft[field.key]?.trim() || !Number.isFinite(value) || value < field.min || value > field.max) {
          throw new Error(`${field.label} must be between ${field.min} and ${field.max}.`);
        }
        if (["MarginL", "MarginR", "MarginV", "Encoding"].includes(field.key) && !Number.isInteger(value)) {
          throw new Error(`${field.label} must be a whole number.`);
        }
      }
      for (const field of colorFields) assColorToHex(draft[field.key]);
      if (!alignmentOptions.some((option) => option.value === draft.Alignment)) throw new Error("Choose an alignment.");
      if (!["1", "3"].includes(draft.BorderStyle)) throw new Error("Choose a border style.");
      onSave(draft);
      setError(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  };
  const primaryMatch = /^&H[0-9a-f]{8}&?$/i.test(draft.PrimaryColour);
  const previewColor = primaryMatch ? assColorToHex(draft.PrimaryColour) : undefined;

  return (
    <Stack gap="md">
      {error && <Alert color="red" role="alert">{error}</Alert>}
      <SimpleGrid cols={{ base: 1, sm: 2 }}>
        <TextInput label="Style name" value={draft.Name} onChange={(event) => update("Name", event.currentTarget.value)} />
        <Select label="Font family" description="Common and imported fonts. Video preview uses the bundled fallback."
          searchable allowDeselect={false} nothingFoundMessage="No matching fonts"
          data={[...new Set([...FONT_FAMILIES, ...fontFamilies, initial.Fontname])].filter(Boolean).sort((a, b) => a.localeCompare(b))}
          value={draft.Fontname} onChange={(value) => { if (value) update("Fontname", value); }} />
      </SimpleGrid>
      <Group>
        {["Bold", "Italic", "Underline", "StrikeOut"].map((key) => (
          <Checkbox key={key} label={key === "StrikeOut" ? "Strikeout" : key}
            checked={Number(draft[key]) !== 0}
            onChange={(event) => update(key, event.currentTarget.checked ? "-1" : "0")} />
        ))}
      </Group>
      <SimpleGrid cols={{ base: 1, sm: 2 }}>
        {colorFields.map(({ key, label }) => {
          const valid = /^&H[0-9a-f]{8}&?$/i.test(draft[key]);
          return (
            <ColorInput key={key} label={label} format="hexa"
              value={valid ? assColorToHex(draft[key]) : draft[key]}
              error={!valid ? "Use #RRGGBBAA, including opacity." : undefined}
              onChange={(value) => {
                update(key, /^#[0-9a-f]{8}$/i.test(value) ? hexToAssColor(value) : value);
              }} />
          );
        })}
      </SimpleGrid>
      <SimpleGrid cols={{ base: 2, sm: 3 }}>
        {numericFields.map(({ key, label, min, max }) => (
          <NumberField key={key} label={label} min={min} max={max} value={draft[key]}
            allowDecimal={!["MarginL", "MarginR", "MarginV", "Encoding"].includes(key)}
            onChange={(value) => update(key, String(value))} />
        ))}
      </SimpleGrid>
      <SimpleGrid cols={{ base: 1, sm: 2 }}>
        <Select label="Alignment" data={alignmentOptions} value={draft.Alignment} allowDeselect={false}
          onChange={(value) => { if (value) update("Alignment", value); }} />
        <Select label="Border style" data={[{ value: "1", label: "Outline + shadow" }, { value: "3", label: "Opaque box" }]}
          value={draft.BorderStyle} allowDeselect={false}
          onChange={(value) => { if (value) update("BorderStyle", value); }} />
      </SimpleGrid>
      <Paper withBorder p="lg" className="style-preview">
        <Text size="xs" c="dimmed" mb="sm">Font and text colour preview (not an ASS renderer)</Text>
        <div style={{
          fontFamily: draft.Fontname,
          fontSize: Math.min(96, Math.max(1, Number(draft.Fontsize) || 1)),
          fontWeight: Number(draft.Bold) ? "bold" : "normal",
          fontStyle: Number(draft.Italic) ? "italic" : "normal",
          textDecoration: [Number(draft.Underline) ? "underline" : "", Number(draft.StrikeOut) ? "line-through" : ""].join(" "),
          color: previewColor,
        }}>The quick brown fox jumps over the lazy dog.</div>
      </Paper>
      <Group>
        <Button onClick={submit}>Save style</Button>
        <Button variant="default" onClick={onCancel}>Cancel</Button>
      </Group>
    </Stack>
  );
};

export const StylesScreen = () => {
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
  const selected = script.styles.find((style) => style.Name === selectedName) ?? script.styles[0];
  const usage = script.events.filter((event) => event.style === selected?.Name).length;
  const formStyle = pending ?? (selected ? { ...createStyle(selected.Name), ...selected } : null);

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

  return (
    <Stack className="screen" p="lg" gap="md">
      <Group justify="space-between">
        <Title order={2}>Styles</Title>
        <Group>
          <Button size="xs" variant="default" disabled={!canUndo} onClick={() => undo()}>Undo</Button>
          <Button size="xs" variant="default" disabled={!canRedo} onClick={() => redo()}>Redo</Button>
        </Group>
      </Group>
      <Text c="dimmed">Manage script styles. Saved changes apply to all subtitles using the style and are included in .ass exports.</Text>
      <Group align="end">
        <Select label="Script style" data={script.styles.map((style) => style.Name)} value={selected?.Name ?? null}
          allowDeselect={false} onChange={(value) => {
            setSelectedName(value);
            setPending(null);
            setReplacement(null);
            setError(null);
          }} />
        <Button variant="default" onClick={() => setPending(createStyle(uniqueStyleName(script.styles)))}>New style</Button>
        <Button variant="default" disabled={!selected} onClick={() => {
          if (selected) setPending({ ...createStyle(selected.Name), ...selected, Name: uniqueStyleName(script.styles, `${selected.Name} copy`) });
        }}>Duplicate</Button>
      </Group>
      {error && <Alert color="red" role="alert">{error}</Alert>}
      {selected && !pending && (
        <Group align="end">
          <Text size="sm">Used by {usage} subtitle(s).</Text>
          {usage > 0 && script.styles.length > 1 && (
            <Select label="Replacement when deleting" placeholder="Choose a style"
              data={script.styles.filter((style) => style.Name !== selected.Name).map((style) => style.Name)}
              value={replacement} onChange={setReplacement} />
          )}
          <Button color="red" variant="light" disabled={script.styles.length < 2} onClick={remove}>Delete style</Button>
        </Group>
      )}
      {formStyle && <StyleForm key={JSON.stringify([formRevision, pending !== null, selected?.Name, formStyle])} initial={formStyle}
        fontFamilies={script.styles.map((style) => style.Fontname)}
        onCancel={() => { setPending(null); setFormRevision((value) => value + 1); setError(null); }}
        onSave={(draft) => {
          setScript(saveStyle(script, pending ? null : selected.Name, draft));
          setSelectedName(draft.Name.trim());
          setPending(null);
          setError(null);
        }} />}
    </Stack>
  );
};
