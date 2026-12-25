import { Group, Select, Stack, Text, Textarea, TextInput } from "@mantine/core";
import { Bold, Italic, Strikethrough, Underline } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { formatAssTimeMs, parseAssTime } from "../../utils/ass/ass";
import type { SubtitleItem } from "../../utils/ass/types";
import { wrapSelection } from "../../utils/editor/subtitles";
import { MIN_SUBTITLE_MS } from "../../utils/editor/timeline";
import { IconButton } from "../IconButton";

type SubtitlePanelProps = {
  item: SubtitleItem | null;
  styleNames: string[];
  /** Total visible characters across all subtitles in the script. */
  totalCharacters: number;
  selectedStyle: string | null;
  onStyleChange: (style: string) => void;
  /** `coalesceKey` merges consecutive text edits from one editing session into one undo step. */
  onChange: (patch: Partial<SubtitleItem>, coalesceKey?: string) => void;
};

/** Shows ASS line breaks (\N) as real newlines so the text is easy to edit. */
const toDisplayText = (text: string) => text.replace(/\\[Nn]/g, "\n");
const toAssText = (text: string) => text.replace(/\r?\n/g, "\\N");

const TIME_FIELD_WIDTH = 136;
const STYLE_FIELD_WIDTH = 120;

const TimeField = ({
  label,
  ms,
  disabled,
  onCommit,
}: {
  label: string;
  ms: number;
  disabled: boolean;
  onCommit: (ms: number) => void;
}) => {
  const formatted = formatAssTimeMs(ms);
  const [draft, setDraft] = useState(formatted);
  const [error, setError] = useState(false);

  // Follow external changes (for example, dragging on the waveform).
  useEffect(() => {
    setDraft(formatted);
    setError(false);
  }, [formatted]);

  const commit = () => {
    try {
      const value = parseAssTime(draft);
      onCommit(value);
      setDraft(formatAssTimeMs(value));
      setError(false);
    } catch {
      setError(true);
      setDraft(formatted);
    }
  };

  return (
    <TextInput
      label={label}
      size="xs"
      w={TIME_FIELD_WIDTH}
      disabled={disabled}
      value={draft}
      error={error ? "Use H:MM:SS.cc" : undefined}
      // Only digits, ":" and "." can be typed; full validation still happens on commit.
      onChange={(e) => setDraft(e.currentTarget.value.replace(/[^0-9:.]/g, ""))}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit();
      }}
    />
  );
};

export const SubtitlePanel = ({
  item,
  styleNames,
  totalCharacters,
  selectedStyle,
  onStyleChange,
  onChange,
}: SubtitlePanelProps) => {
  const textRef = useRef<HTMLTextAreaElement>(null);
  // Each focus starts a new text editing session, so typing is one undo step and a wrap button press is another.
  const sessionRef = useRef(0);

  const itemId = item?.id;

  const changeText = (text: string) => {
    onChange({ text: toAssText(text) }, `text:${itemId}:${sessionRef.current}`);
  };

  const applyWrap = (open: string, close: string) => {
    const el = textRef.current;
    if (!el || !item) return;
    sessionRef.current += 1;
    const display = toDisplayText(item.text);
    const wrapped = wrapSelection(
      display,
      el.selectionStart,
      el.selectionEnd,
      open,
      close,
    );
    changeText(wrapped.text);
    // Restore the selection after React re-renders the textarea.
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(wrapped.start, wrapped.end);
    });
  };

  return (
    <Stack className="subtitle-panel" gap="sm">
      <Stack className="subtitle-box" gap="sm">
        <Group align="flex-end" gap="md" wrap="wrap">
          <Group
            className="subtitle-fields"
            align="flex-start"
            gap="xs"
            wrap="nowrap"
          >
            <TimeField
              label="Start"
              ms={item?.start ?? 0}
              disabled={!item}
              // Moving Start past End shifts End so the block keeps its length instead of collapsing.
              onCommit={(start) => {
                if (!item) return;
                if (start <= item.end) return onChange({ start });
                const length = Math.max(item.end - item.start, MIN_SUBTITLE_MS);
                onChange({ start, end: start + length });
              }}
            />
            <TimeField
              label="End"
              ms={item?.end ?? 0}
              disabled={!item}
              // Moving End before Start shifts Start back, keeping the length and never going below 0.
              onCommit={(end) => {
                if (!item) return;
                if (end >= item.start) return onChange({ end });
                const length = Math.max(item.end - item.start, MIN_SUBTITLE_MS);
                const start = Math.max(0, end - length);
                onChange({
                  start,
                  end: Math.max(end, start + MIN_SUBTITLE_MS),
                });
              }}
            />
            <TextInput
              label="Duration"
              size="xs"
              w={TIME_FIELD_WIDTH}
              disabled={!item}
              readOnly
              value={formatAssTimeMs(
                Math.max(0, (item?.end ?? 0) - (item?.start ?? 0)),
              )}
            />
            <Select
              label="Style"
              size="xs"
              w={STYLE_FIELD_WIDTH}
              disabled={!item}
              data={styleNames}
              value={selectedStyle}
              placeholder="Mixed styles"
              allowDeselect={false}
              onChange={(style) => {
                if (style) onStyleChange(style);
              }}
            />
          </Group>
          <Group gap="xs" wrap="nowrap">
            <IconButton
              label="Bold"
              icon={Bold}
              disabled={!item}
              onClick={() => applyWrap("{\\b1}", "{\\b0}")}
            />
            <IconButton
              label="Italic"
              icon={Italic}
              disabled={!item}
              onClick={() => applyWrap("{\\i1}", "{\\i0}")}
            />
            <IconButton
              label="Underline"
              icon={Underline}
              disabled={!item}
              onClick={() => applyWrap("{\\u1}", "{\\u0}")}
            />
            <IconButton
              label="Strikethrough"
              icon={Strikethrough}
              disabled={!item}
              onClick={() => applyWrap("{\\s1}", "{\\s0}")}
            />
          </Group>
        </Group>
        <div className="subtitle-text-field">
          <Textarea
            ref={textRef}
            autosize
            minRows={3}
            maxRows={3}
            disabled={!item}
            placeholder="Select a subtitle to edit its text and timing."
            value={toDisplayText(item?.text ?? "")}
            onFocus={() => {
              sessionRef.current += 1;
            }}
            onChange={(e) => changeText(e.currentTarget.value)}
          />
          <Text className="subtitle-text-total" size="xs" c="dimmed">
            Total characters: {totalCharacters.toLocaleString()}
          </Text>
        </div>
      </Stack>
    </Stack>
  );
};
