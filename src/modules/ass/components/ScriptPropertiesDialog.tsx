import { Button, Select, Stack, Switch, TextInput } from "@mantine/core";
import { useAtom, useSetAtom } from "jotai";
import { useState } from "react";
import { scriptAtom } from "@/modules/ass/state/script";
import { dialogAtom } from "@/state/ui";
import { NumberField } from "@/components/NumberField";
import {
  DialogContent,
  DialogFooter,
  DialogLayout,
} from "@/components/DialogLayout";
import {
  WRAP_STYLES,
  SCRIPT_INFO_FIELDS,
  YCBCR_MATRICES,
} from "@/config/dialogs";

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
          {SCRIPT_INFO_FIELDS.map(({ key, label }) => (
            <TextInput
              key={key}
              label={label}
              value={draft[key] ?? ""}
              onChange={(event) => update(key, event.currentTarget.value)}
              data-autofocus={key === "Title" || undefined}
            />
          ))}
          <NumberField
            label="Resolution X"
            value={draft.PlayResX ?? ""}
            onChange={(value) => update("PlayResX", String(value))}
            allowDecimal={false}
            min={1}
          />
          <NumberField
            label="Resolution Y"
            value={draft.PlayResY ?? ""}
            onChange={(value) => update("PlayResY", String(value))}
            allowDecimal={false}
            min={1}
          />
          <Select
            label="YCbCr matrix"
            data={YCBCR_MATRICES}
            value={draft["YCbCr Matrix"] ?? "TV.601"}
            onChange={(value) => update("YCbCr Matrix", value ?? "TV.601")}
            allowDeselect={false}
          />
          <Switch
            label="Scale border and shadow"
            checked={scaled}
            onChange={(event) =>
              update(
                "ScaledBorderAndShadow",
                event.currentTarget.checked ? "yes" : "no",
              )
            }
          />
          <Select
            label="Wrap style"
            data={WRAP_STYLES}
            value={draft.WrapStyle ?? "0"}
            onChange={(value) => update("WrapStyle", value ?? "0")}
            allowDeselect={false}
          />
        </Stack>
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
