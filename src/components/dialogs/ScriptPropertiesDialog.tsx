import { Button, Select, Stack, Switch, TextInput } from "@mantine/core";
import { useAtom, useSetAtom } from "jotai";
import { useState } from "react";
import { scriptAtom } from "../../state/script";
import { dialogAtom } from "../../state/ui";
import { NumberField } from "../NumberField";
import { DialogContent, DialogFooter, DialogLayout } from "./DialogLayout";

const WRAP_STYLES = [
  { value: "0", label: "0 - Smart wrapping, top line wider" },
  { value: "1", label: "1 - End-of-line wrapping" },
  { value: "2", label: "2 - No word wrapping" },
  { value: "3", label: "3 - Smart wrapping, bottom line wider" },
];

const TEXT_FIELDS: { key: string; label: string }[] = [
  { key: "Title", label: "Title" },
  { key: "Original Script", label: "Original script" },
  { key: "Original Translation", label: "Original translation" },
  { key: "Original Editing", label: "Original editing" },
  { key: "Original Timing", label: "Original timing" },
  { key: "Script Updated By", label: "Script updated by" },
  { key: "Update Details", label: "Update details" },
];

/** Edits the [Script Info] section. Keys not listed here are kept as they are. */
export const ScriptPropertiesDialog = () => {
  const [script, setScript] = useAtom(scriptAtom);
  const setDialog = useSetAtom(dialogAtom);
  const info = script.info;
  const [draft, setDraft] = useState<Record<string, string>>(() => ({
    ...info,
  }));
  const update = (key: string, value: string) =>
    setDraft((current) => ({ ...current, [key]: value }));
  const scaled = (draft.ScaledBorderAndShadow ?? "yes") === "yes";

  const apply = () => {
    const next: Record<string, string> = { ...info };
    for (const [key, value] of Object.entries(draft)) {
      if (value.trim() === "") delete next[key];
      else next[key] = value;
    }
    setScript((s) => ({ ...s, info: next }));
    setDialog(null);
  };

  return (
    <DialogLayout>
      <DialogContent>
        <Stack gap="sm">
          {TEXT_FIELDS.map(({ key, label }) => (
            <TextInput
              key={key}
              label={label}
              value={draft[key] ?? ""}
              onChange={(event) => update(key, event.currentTarget.value)}
              data-autofocus={key === "Title" || undefined}
            />
          ))}
        </Stack>
        <NumberField
          label="Play resolution X"
          value={draft.PlayResX ?? ""}
          onChange={(value) => update("PlayResX", String(value))}
          allowDecimal={false}
          min={1}
        />
        <NumberField
          label="Play resolution Y"
          value={draft.PlayResY ?? ""}
          onChange={(value) => update("PlayResY", String(value))}
          allowDecimal={false}
          min={1}
        />
        <Select
          label="Wrap style"
          data={WRAP_STYLES}
          value={draft.WrapStyle ?? "0"}
          onChange={(value) => update("WrapStyle", value ?? "0")}
          allowDeselect={false}
        />
        <Switch
          label="Scale border and shadow with play resolution"
          checked={scaled}
          onChange={(event) =>
            update(
              "ScaledBorderAndShadow",
              event.currentTarget.checked ? "yes" : "no",
            )
          }
        />
      </DialogContent>
      <DialogFooter>
        <Button variant="default" onClick={() => setDialog(null)}>
          Cancel
        </Button>
        <Button onClick={apply}>Apply</Button>
      </DialogFooter>
    </DialogLayout>
  );
};
