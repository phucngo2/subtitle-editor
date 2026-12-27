import { Button, Group, SegmentedControl, Stack, Text } from "@mantine/core";
import { useState } from "react";
import type { SubtitleItem } from "../../utils/ass/types";
import { applyKaraoke, stripKaraoke } from "../../utils/editor/karaoke";
import { ScopeField, useScope } from "./ScopeField";

type KaraokeMode = "split" | "timing" | "clear";

type KaraokeFormProps = {
  events: SubtitleItem[];
  selectedIds: string[];
  /** Receives the whole new list so the change is one undo step. */
  onApply: (events: SubtitleItem[]) => void;
  /** Starts the play-and-mark timing session for the one subtitle in scope. */
  onStartTiming: (event: SubtitleItem) => void;
  onClose: () => void;
};

/** Form state lives here so it resets each time the modal opens. */
export const KaraokeForm = ({
  events,
  selectedIds,
  onApply,
  onStartTiming,
  onClose,
}: KaraokeFormProps) => {
  const [mode, setMode] = useState<KaraokeMode>("split");
  const scopeField = useScope(events, selectedIds);
  const ids = scopeField.ids;
  const affected = ids.size;
  // Timing works on one subtitle at a time, since the audio plays from that subtitle's start.
  const timingTarget =
    mode === "timing" && affected === 1
      ? events.find((event) => ids.has(event.id))
      : undefined;
  const timingBlocked = mode === "timing" && !timingTarget;

  const apply = () => {
    if (mode === "timing") {
      if (timingTarget) {
        onStartTiming(timingTarget);
        onClose();
      }
      return;
    }
    onApply(
      events.map((event) => {
        if (!ids.has(event.id)) return event;
        const text =
          mode === "split"
            ? applyKaraoke(event.text, event.end - event.start)
            : stripKaraoke(event.text);
        return text === event.text ? event : { ...event, text };
      }),
    );
    onClose();
  };

  return (
    <Stack gap="md">
      <SegmentedControl
        fullWidth
        value={mode}
        onChange={(value) => setMode(value as KaraokeMode)}
        data={[
          { value: "split", label: "Split and time" },
          { value: "timing", label: "Time syllables" },
          { value: "clear", label: "Remove karaoke" },
        ]}
      />
      <Text size="sm" c="dimmed">
        {mode === "split"
          ? "Splits each subtitle's text into syllables and sets a \\k tag on each one. The sweep fills over the subtitle's length. Existing \\k tags are replaced."
          : mode === "timing"
            ? "Play the audio and press the mark key at the end of each syllable, like Aegisub's karaoke timing. Works on one subtitle at a time."
            : "Removes \\k tags and keeps all other override tags."}
      </Text>
      <ScopeField {...scopeField} />
      <Text size="sm" c="dimmed">
        {affected} subtitle(s) will be affected.
        {timingBlocked ? " Select exactly one subtitle to time." : ""}
      </Text>
      <Group justify="flex-end" gap="xs">
        <Button variant="default" onClick={onClose}>
          Cancel
        </Button>
        <Button
          onClick={apply}
          disabled={mode === "timing" ? timingBlocked : affected === 0}
        >
          {mode === "timing" ? "Start timing" : "Apply"}
        </Button>
      </Group>
    </Stack>
  );
};
