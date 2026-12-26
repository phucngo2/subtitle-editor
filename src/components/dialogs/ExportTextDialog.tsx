import {
  Button,
  Group,
  MultiSelect,
  Radio,
  SegmentedControl,
  Stack,
  Switch,
  Text,
} from "@mantine/core";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { useMemo, useState } from "react";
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
import { SettingsGroup } from "./settings/SettingsGroup";

type ScopeKind = ExportScope["kind"];

const FORMAT_OPTIONS: { value: ExportFormat; label: string }[] = [
  { value: "copy", label: "Copy to clipboard" },
  { value: "md", label: "Markdown (.md)" },
  { value: "txt", label: "Plain text (.txt)" },
  { value: "srt", label: "SubRip (.srt)" },
  { value: "vtt", label: "WebVTT (.vtt)" },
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
  const [scopeKind, setScopeKind] = useState<ScopeKind>(
    selectedIds.length > 0 ? "selected" : "all",
  );
  const [styleNames, setStyleNames] = useState<string[]>([]);

  const styleOptions = useMemo(
    () => [
      ...new Set(
        script.styles.map((style) => style.Name).filter((name) => !!name),
      ),
    ],
    [script.styles],
  );

  const scope: ExportScope =
    scopeKind === "selected"
      ? { kind: "selected", ids: selectedIds }
      : scopeKind === "styles"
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
    <Stack gap="lg" pt="md">
      <SettingsGroup title="Format">
        <Radio.Group
          value={format}
          onChange={(value) => setFormat(value as ExportFormat)}
          aria-label="Format"
        >
          <Stack gap="xs">
            {FORMAT_OPTIONS.map((option) => (
              <Radio
                key={option.value}
                value={option.value}
                label={option.label}
              />
            ))}
          </Stack>
        </Radio.Group>
      </SettingsGroup>

      {timed ? (
        <Text size="sm" c="dimmed">
          SRT and WebVTT always include timestamps.
        </Text>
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
        <Radio.Group
          value={scopeKind}
          onChange={(value) => setScopeKind(value as ScopeKind)}
          aria-label="Lines"
        >
          <Stack gap="xs">
            <Radio
              value="selected"
              label={`Selected lines (${selectedIds.length})`}
              disabled={selectedIds.length === 0}
            />
            <Radio value="all" label="All lines" />
            <Radio value="styles" label="Styles" />
          </Stack>
        </Radio.Group>
        {scopeKind === "styles" && (
          <MultiSelect
            data={styleOptions}
            value={styleNames}
            onChange={setStyleNames}
            placeholder="Choose one or more styles"
            aria-label="Styles"
            searchable
          />
        )}
      </SettingsGroup>

      <Group justify="space-between" wrap="nowrap">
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
      </Group>
    </Stack>
  );
};
