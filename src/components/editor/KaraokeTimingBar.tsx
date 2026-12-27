import {
  Badge,
  Box,
  Button,
  Group,
  Paper,
  Stack,
  Text,
  UnstyledButton,
} from "@mantine/core";
import { Check, Flag, Play, Undo2, X } from "lucide-react";
import { useHotkeyLabels } from "../../hooks/useHotkeyLabels";
import type { KaraokeTiming } from "../../utils/editor/karaoke";
import { Hint } from "./Hint";

/** Click mode for editing syllable boundaries. Set from the Karaoke row. */
export type SplitMode = "split" | "join";

type KaraokeTimingBarProps = {
  timing: KaraokeTiming;
  canMark: boolean;
  activeMode: SplitMode | null;
  onPlayFromStart: () => void;
  onMark: () => void;
  onUndo: () => void;
  onSplitAt: (unit: number) => void;
  onJoinAt: (unit: number) => void;
  onApply: () => void;
  onCancel: () => void;
};

const formatSeconds = (ms: number): string => `${(ms / 1000).toFixed(2)}s`;

/** Shows a line break unit as a return symbol, since it is otherwise invisible. */
const unitLabel = (unit: string): string =>
  /^\\[Nn]$/.test(unit) ? "⏎" : unit;

/**
 * Karaoke timing controls shown while a subtitle's syllables are being timed. Before any mark, the Join and Split
 * modes from the Karaoke row edit the syllable boundaries by clicking the characters. Then play the audio, press
 * the mark key at the end of each syllable, and Apply.
 */
export const KaraokeTimingBar = ({
  timing,
  canMark,
  activeMode,
  onPlayFromStart,
  onMark,
  onUndo,
  onSplitAt,
  onJoinAt,
  onApply,
  onCancel,
}: KaraokeTimingBarProps) => {
  const hotkey = useHotkeyLabels();
  const marked = timing.ends.length;
  const total = timing.syllables.length;
  const complete = marked === total;
  // The syllable that the next mark will end.
  const current = complete ? -1 : marked;
  const splitStarts = new Set(timing.splits);

  const onUnitClick = (unit: number) => {
    if (activeMode === "split") onSplitAt(unit);
    if (activeMode === "join") onJoinAt(unit);
  };

  return (
    <Paper withBorder p="sm" radius="md" aria-label="Karaoke timing">
      <Stack gap="xs">
        <Text size="xs" fw={600}>
          Karaoke timing: {marked} / {total} syllables
        </Text>
        <Group gap={0} wrap="wrap" aria-label="Characters">
          {timing.units.map((unit, index) => {
            const isStart = splitStarts.has(index);
            return (
              <UnstyledButton
                key={index}
                onClick={() => onUnitClick(index)}
                disabled={!activeMode}
                aria-label={
                  isStart ? `Split before ${unit}` : `Character ${unit}`
                }
                style={{
                  whiteSpace: "pre",
                  borderLeft: isStart
                    ? "2px solid var(--mantine-color-orange-6)"
                    : "2px solid transparent",
                  cursor: activeMode ? "pointer" : "default",
                  padding: "2px 0",
                }}
              >
                <Box component="span" fz="sm">
                  {unitLabel(unit)}
                </Box>
              </UnstyledButton>
            );
          })}
        </Group>
        <Group gap={4} wrap="wrap">
          {timing.syllables.map((syllable, index) => (
            <Badge
              key={index}
              variant={index === current ? "filled" : "light"}
              color={index < marked ? "teal" : "gray"}
              size="lg"
              tt="none"
            >
              {syllable}
              {index < marked ? ` ${formatSeconds(timing.ends[index])}` : ""}
            </Badge>
          ))}
        </Group>
        <Group gap="xs" justify="space-between">
          <Group gap="xs">
            <Hint label="Play from the subtitle start">
              <Button
                variant="default"
                leftSection={<Play size={16} />}
                onClick={onPlayFromStart}
                disabled={!canMark}
              >
                Play
              </Button>
            </Hint>
            <Hint
              label="Mark the end of the current syllable"
              shortcut={hotkey("karaoke.mark")}
            >
              <Button
                onClick={onMark}
                disabled={!canMark || complete}
                leftSection={<Flag size={16} />}
              >
                Mark
              </Button>
            </Hint>
            <Hint label="Undo the last mark" shortcut={hotkey("karaoke.undo")}>
              <Button
                variant="default"
                leftSection={<Undo2 size={16} />}
                onClick={onUndo}
                disabled={marked === 0}
              >
                Undo
              </Button>
            </Hint>
          </Group>
          <Group gap="xs">
            <Button
              variant="default"
              leftSection={<X size={16} />}
              onClick={onCancel}
            >
              Cancel
            </Button>
            <Button
              leftSection={<Check size={16} />}
              onClick={onApply}
              disabled={!complete}
            >
              Apply
            </Button>
          </Group>
        </Group>
      </Stack>
    </Paper>
  );
};
