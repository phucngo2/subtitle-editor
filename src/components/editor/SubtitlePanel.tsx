import { Button, Group, Select, Stack, Text, Textarea, TextInput } from "@mantine/core";
import { useEffect, useRef, useState } from "react";
import { formatAssTime, parseAssTime } from "../../utils/ass/ass";
import type { SubtitleItem } from "../../utils/ass/types";
import { wrapSelection } from "../../utils/editor/subtitles";

type SubtitlePanelProps = {
  item: SubtitleItem | null;
  styleNames: string[];
  /** `coalesceKey` merges consecutive text edits from one editing session into one undo step. */
  onChange: (patch: Partial<SubtitleItem>, coalesceKey?: string) => void;
};

/** Shows ASS line breaks (\N) as real newlines so the text is easy to edit. */
const toDisplayText = (text: string) => text.replace(/\\[Nn]/g, "\n");
const toAssText = (text: string) => text.replace(/\r?\n/g, "\\N");

const TimeField = ({ label, ms, onCommit }: { label: string; ms: number; onCommit: (ms: number) => void }) => {
  const formatted = formatAssTime(ms);
  const [draft, setDraft] = useState(formatted);
  const [error, setError] = useState(false);

  // Follow external changes (for example, dragging on the waveform).
  useEffect(() => {
    setDraft(formatted);
    setError(false);
  }, [formatted]);

  const commit = () => {
    try {
      onCommit(parseAssTime(draft));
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
      value={draft}
      error={error ? "Use H:MM:SS.cc" : undefined}
      onChange={(e) => setDraft(e.currentTarget.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit();
      }}
    />
  );
};

export const SubtitlePanel = ({ item, styleNames, onChange }: SubtitlePanelProps) => {
  const textRef = useRef<HTMLTextAreaElement>(null);
  // Each focus starts a new text editing session, so typing is one undo step and a wrap button press is another.
  const sessionRef = useRef(0);

  if (!item) {
    return (
      <Stack className="subtitle-panel" gap="xs">
        <Text c="dimmed" size="sm">Select a subtitle to edit its text and timing.</Text>
      </Stack>
    );
  }

  const itemId = item.id;

  const changeText = (text: string) => {
    onChange({ text: toAssText(text) }, `text:${itemId}:${sessionRef.current}`);
  };

  const applyWrap = (open: string, close: string) => {
    const el = textRef.current;
    if (!el || !item) return;
    sessionRef.current += 1;
    const display = toDisplayText(item.text);
    const wrapped = wrapSelection(display, el.selectionStart, el.selectionEnd, open, close);
    changeText(wrapped.text);
    // Restore the selection after React re-renders the textarea.
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(wrapped.start, wrapped.end);
    });
  };

  return (
    <Stack className="subtitle-panel" gap="sm">
      <Group grow align="flex-end">
        <TimeField label="Start" ms={item.start} onCommit={(start) => onChange({ start })} />
        <TimeField label="End" ms={item.end} onCommit={(end) => onChange({ end })} />
      </Group>
      <Select
        label="Style"
        size="xs"
        data={styleNames}
        value={item.style}
        allowDeselect={false}
        onChange={(style) => style && onChange({ style })}
      />
      <Group gap="xs">
        <Button size="compact-sm" variant="default" onClick={() => applyWrap("{\\b1}", "{\\b0}")}>
          <b>B</b>
        </Button>
        <Button size="compact-sm" variant="default" onClick={() => applyWrap("{\\i1}", "{\\i0}")}>
          <i>I</i>
        </Button>
        <Button size="compact-sm" variant="default" onClick={() => applyWrap("{\\u1}", "{\\u0}")}>
          <u>U</u>
        </Button>
      </Group>
      <Textarea
        ref={textRef}
        label="Text"
        autosize
        minRows={3}
        value={toDisplayText(item.text)}
        onFocus={() => {
          sessionRef.current += 1;
        }}
        onChange={(e) => changeText(e.currentTarget.value)}
      />
    </Stack>
  );
};
