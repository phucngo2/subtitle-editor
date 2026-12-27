import { DialogContent, DialogFooter, DialogLayout } from "./DialogLayout";
import { Button, SegmentedControl, Switch, Text } from "@mantine/core";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { useState } from "react";
import { scriptAtom } from "../../state/script";
import { dialogAtom, selectedIdsAtom } from "../../state/ui";
import {
  EXPORT_EXTENSION,
  formatExport,
  isTimedFormat,
  selectExportItems,
  type ExportFormat,
  type ExportScope,
  type TimeFormat,
} from "../../utils/ass/exportText";
import { saveTextFile } from "../../utils/fileExport";
import { notify } from "../../utils/notify";
import { ScopeField, useScope } from "./ScopeField";
import { SettingsGroup } from "./settings/SettingsGroup";

const FORMAT_OPTIONS: {
  value: ExportFormat;
  label: string;
  description: string;
}[] = [
  {
    value: "copy",
    label: "Clipboard",
    description: "Copy the subtitles to the clipboard.",
  },
  {
    value: "md",
    label: "Markdown",
    description: "Save the subtitles as a Markdown file (.md).",
  },
  {
    value: "txt",
    label: "Text",
    description: "Save the subtitles as a plain text file (.txt).",
  },
  {
    value: "srt",
    label: "SubRip",
    description: "Save the subtitles as a SubRip subtitle file (.srt).",
  },
  {
    value: "vtt",
    label: "WebVTT",
    description: "Save the subtitles as a WebVTT subtitle file (.vtt).",
  },
];

const TIME_FORMAT_OPTIONS = [
  { value: "ass", label: "ASS  0:01:02.50" },
  { value: "srt", label: "SRT  00:01:02,500" },
];

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

/** Exports the subtitles as text: copied to the clipboard, or saved as .md, .txt, .srt or .vtt. */
export const ExportTextDialog = () => {
  const script = useAtomValue(scriptAtom);
  const [selectedIds] = useAtom(selectedIdsAtom);
  const setDialog = useSetAtom(dialogAtom);

  const [format, setFormat] = useState<ExportFormat>("copy");
  const [withTimestamps, setWithTimestamps] = useState(true);
  const [timeFormat, setTimeFormat] = useState<TimeFormat>("ass");
  const scopeField = useScope(script.events, selectedIds);
  const { mode, styleNames } = scopeField;

  const scope: ExportScope =
    mode === "selected"
      ? { kind: "selected", ids: selectedIds }
      : mode === "styles"
        ? { kind: "styles", names: styleNames }
        : { kind: "all" };
  const items = selectExportItems(script.events, scope);
  const timed = isTimedFormat(format);
  const count = `${items.length} ${items.length === 1 ? "subtitle" : "subtitles"}`;

  const handleExport = async () => {
    const content = formatExport(items, {
      format,
      withTimestamps,
      timeFormat,
    });
    if (format === "copy") {
      try {
        await navigator.clipboard.writeText(content);
        notify(`Copied ${count}`);
        setDialog(null);
      } catch {
        notify("Could not write to the clipboard.");
      }
      return;
    }
    const extension = EXPORT_EXTENSION[format];
    const name = `subtitles.${extension}`;
    try {
      if (await saveTextFile(name, content, extension)) {
        notify(`Exported ${name} (${count})`);
        setDialog(null);
      }
    } catch (error) {
      notify(`Export failed: ${errorText(error)}`);
    }
  };

  return (
    <DialogLayout>
      <DialogContent>
        <SettingsGroup title="Format">
          <SegmentedControl
            fullWidth
            value={format}
            onChange={(value) => setFormat(value as ExportFormat)}
            data={FORMAT_OPTIONS.map((option) => ({
              value: option.value,
              label: option.label,
            }))}
          />
          <Text size="sm" c="dimmed">
            {
              FORMAT_OPTIONS.find((option) => option.value === format)
                ?.description
            }
          </Text>
        </SettingsGroup>

        {timed ? (
          <></>
        ) : (
          <SettingsGroup
            title="Timestamps"
            action={
              <Switch
                checked={withTimestamps}
                onChange={(event) =>
                  setWithTimestamps(event.currentTarget.checked)
                }
                aria-label="Include timestamps"
              />
            }
          >
            {withTimestamps && (
              <SegmentedControl
                fullWidth
                value={timeFormat}
                onChange={(value) => setTimeFormat(value as TimeFormat)}
                data={TIME_FORMAT_OPTIONS}
              />
            )}
          </SettingsGroup>
        )}

        <SettingsGroup title="Lines">
          <ScopeField {...scopeField} />
        </SettingsGroup>
      </DialogContent>
      <DialogFooter justify="space-between">
        <Text size="sm" c={items.length ? "dimmed" : "red"}>
          {items.length
            ? `${count} will be exported`
            : "No subtitles to export"}
        </Text>
        <Button
          onClick={() => void handleExport()}
          disabled={items.length === 0}
        >
          {format === "copy" ? "Copy" : `Export .${EXPORT_EXTENSION[format]}`}
        </Button>
      </DialogFooter>
    </DialogLayout>
  );
};
