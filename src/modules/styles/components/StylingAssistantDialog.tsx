import {
  Button,
  Stack,
  Switch,
  Text,
  TextInput,
  UnstyledButton,
} from "@mantine/core";
import { useAtomValue, useSetAtom } from "jotai";
import { useMemo, useState, type KeyboardEvent } from "react";
import { editScriptAtom, scriptAtom } from "@/modules/ass/state/script";
import { updateEvent } from "@/modules/subtitles/utils/subtitles";
import { visibleText } from "@/modules/karaoke/utils/karaoke";
import {
  dialogAtom,
  mediaRequestAtom,
  revealAtom,
  selectedIdsAtom,
} from "@/state/ui";
import {
  DialogContent,
  DialogFooter,
  DialogLayout,
} from "@/components/DialogLayout";

/**
 * Applies styles to lines one after another. Type to filter the styles, use Up and Down to pick one,
 * then press Enter to apply it and move to the next line. Double-click also applies.
 */
export const StylingAssistantDialog = () => {
  const script = useAtomValue(scriptAtom);
  const selectedIds = useAtomValue(selectedIdsAtom);
  const editScript = useSetAtom(editScriptAtom);
  const setSelectedIds = useSetAtom(selectedIdsAtom);
  const setReveal = useSetAtom(revealAtom);
  const setMediaRequest = useSetAtom(mediaRequestAtom);
  const setDialog = useSetAtom(dialogAtom);
  const { events, styles } = script;
  const [lineId, setLineId] = useState<string | null>(
    () =>
      events.find((event) => selectedIds.includes(event.id))?.id ??
      events[0]?.id ??
      null,
  );
  const [filter, setFilter] = useState("");
  const [highlight, setHighlight] = useState(0);
  const [seekToLine, setSeekToLine] = useState(true);

  const line = events.find((event) => event.id === lineId) ?? null;
  const index = line ? events.indexOf(line) : -1;
  const styleNames = useMemo(() => styles.map((style) => style.Name), [styles]);
  const query = filter.trim().toLowerCase();
  const matches = styleNames.filter((name) =>
    name.toLowerCase().includes(query),
  );
  const active = matches[Math.min(highlight, matches.length - 1)];

  const updateFilter = (value: string) => {
    setFilter(value);
    setHighlight(0);
  };

  const apply = (styleName: string) => {
    if (!line) return;
    editScript((s) => ({
      ...s,
      events: updateEvent(s.events, line.id, { style: styleName }),
    }));
    // Stay on the last line once there is no next one to move to.
    const next = events[index + 1];
    if (!next) return;
    setLineId(next.id);
    setSelectedIds([next.id]);
    setReveal({ id: next.id });
    if (seekToLine) setMediaRequest({ kind: "seek", ms: next.start });
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setHighlight((prev) =>
        matches.length === 0
          ? 0
          : (prev + step + matches.length) % matches.length,
      );
    } else if (event.key === "Enter" && active) {
      event.preventDefault();
      apply(active);
    }
  };

  return (
    <DialogLayout>
      <DialogContent>
        <Stack gap={4}>
          <Text size="xs" fw={600} c="dimmed" tt="uppercase">
            Current line
          </Text>
          <Text
            size="sm"
            style={{
              padding: "var(--mantine-spacing-xs) var(--mantine-spacing-sm)",
              borderRadius: "var(--mantine-radius-md)",
              background: "var(--mantine-color-default)",
              border: "1px solid var(--mantine-color-default-border)",
            }}
          >
            {line
              ? `${line.style} · ${visibleText(line.text) || "(empty)"}`
              : "No subtitles in this script"}
          </Text>
        </Stack>
        <TextInput
          label="Style"
          description="Enter applies the highlighted style and moves to the next line."
          placeholder="Filter styles"
          value={filter}
          onChange={(event) => updateFilter(event.currentTarget.value)}
          onKeyDown={handleKeyDown}
          error={
            styleNames.length > 0 && matches.length === 0
              ? "No matching style"
              : undefined
          }
          disabled={!line}
          data-autofocus
        />
        <Stack gap={2} role="listbox" aria-label="Styles">
          {matches.map((name, i) => (
            <UnstyledButton
              key={name}
              role="option"
              aria-selected={name === active}
              onMouseEnter={() => setHighlight(i)}
              onDoubleClick={() => apply(name)}
              style={{
                padding: "var(--mantine-spacing-xs) var(--mantine-spacing-sm)",
                borderRadius: "var(--mantine-radius-sm)",
                background:
                  name === active
                    ? "var(--mantine-color-default-hover)"
                    : undefined,
                fontSize: "var(--mantine-font-size-sm)",
              }}
            >
              {name}
            </UnstyledButton>
          ))}
        </Stack>
        <Switch
          label="Seek to the next line's start"
          checked={seekToLine}
          onChange={(event) => setSeekToLine(event.currentTarget.checked)}
        />
      </DialogContent>
      <DialogFooter>
        <Button variant="default" onClick={() => setDialog(null)}>
          Close
        </Button>
      </DialogFooter>
    </DialogLayout>
  );
};
