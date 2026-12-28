import { Button, Group, Popover, Stack, Text, TextInput } from "@mantine/core";
import { Superscript } from "lucide-react";
import { useState, type RefObject } from "react";
import {
  displayToRawOffset,
  furiganaAt,
  setFurigana,
  visibleText,
} from "@/modules/karaoke/utils/karaoke";
import { notify } from "@/helpers/notify";

type FuriganaPopoverProps = {
  disabled: boolean;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  /** The line's raw ASS text. */
  text: string;
  durationMs: number;
  onCommit: (text: string) => void;
};

type Target = { start: number; end: number; label: string; existing: boolean };

/**
 * Adds furigana to the text selected in the subtitle box: pick the text, press the button, type
 * the reading and press Enter. With only the cursor on a word that has a reading, it edits it.
 * The reading is stored in karaoke syntax (`main|reading`), so the old syntax keeps working.
 */
export const FuriganaPopover = ({
  disabled,
  textareaRef,
  text,
  durationMs,
  onCommit,
}: FuriganaPopoverProps) => {
  const [opened, setOpened] = useState(false);
  const [target, setTarget] = useState<Target | null>(null);
  const [reading, setReading] = useState("");

  const open = () => {
    const el = textareaRef.current;
    const start = displayToRawOffset(text, el?.selectionStart ?? 0);
    const end = displayToRawOffset(text, el?.selectionEnd ?? 0);
    const found = furiganaAt(text, start);
    // A bare cursor, or a selection within a word that has a reading, edits that reading.
    const existing =
      found && (start === end || (start >= found.start && end <= found.end))
        ? found
        : null;
    const range =
      start !== end
        ? { start, end }
        : existing && { start: existing.start, end: existing.end };
    const label = range
      ? visibleText(text.slice(range.start, range.end)).trim()
      : "";
    setTarget(
      range && label ? { ...range, label, existing: !!existing } : null,
    );
    setReading(existing?.reading ?? "");
    setOpened(true);
  };

  const apply = (value: string) => {
    if (!target) return;
    const result = setFurigana(
      text,
      target.start,
      target.end,
      value,
      durationMs,
    );
    setOpened(false);
    if (!result) return;
    onCommit(result.text);
    if (result.converted && value.trim())
      notify("The line was split into karaoke syllables to hold the furigana.");
    requestAnimationFrame(() => textareaRef.current?.focus());
  };

  return (
    <Popover
      opened={opened}
      onChange={setOpened}
      position="bottom-start"
      withArrow
      shadow="md"
      trapFocus
    >
      <Popover.Target>
        <Button
          px={8}
          variant="default"
          disabled={disabled}
          aria-label="Furigana"
          title="Furigana: select text, then add its reading"
          onClick={() => (opened ? setOpened(false) : open())}
        >
          <Superscript size={18} aria-hidden="true" />
        </Button>
      </Popover.Target>
      <Popover.Dropdown maw={320}>
        {target ? (
          <Stack gap="sm">
            <div className="furigana-preview" aria-hidden="true">
              <span className="furigana-preview-reading">
                {reading.trim() || "\u00a0"}
              </span>
              <span className="furigana-preview-main">{target.label}</span>
            </div>
            <TextInput
              label="Reading"
              placeholder="e.g. あした"
              value={reading}
              onChange={(e) => setReading(e.currentTarget.value)}
              onKeyDown={(e) => {
                // Enter while an IME is composing confirms the kana, not the reading.
                if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  apply(reading);
                }
              }}
              data-autofocus
            />
            <Text size="xs" c="dimmed">
              Shows above the text once a furigana template is applied (Edit →
              Karaoke → Karaoke Effects).
            </Text>
            <Group justify="flex-end" gap="xs">
              {target.existing && (
                <Button variant="default" color="red" onClick={() => apply("")}>
                  Remove
                </Button>
              )}
              <Button disabled={!reading.trim()} onClick={() => apply(reading)}>
                {target.existing ? "Update" : "Add"}
              </Button>
            </Group>
          </Stack>
        ) : (
          <Text size="sm" c="dimmed">
            Select the text that needs a reading in the subtitle box, or place
            the cursor on a word that already has one.
          </Text>
        )}
      </Popover.Dropdown>
    </Popover>
  );
};
