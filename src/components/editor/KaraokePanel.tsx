import {
  Badge,
  Button,
  Group,
  SegmentedControl,
  Stack,
  Text,
} from "@mantine/core";
import {
  KARAOKE_TAGS,
  syllableDurationsMs,
  type KaraokeTag,
} from "../../utils/editor/karaoke";
import type { KaraokeSession } from "../../screens/editor/hooks/useKaraoke";

type KaraokePanelProps = {
  session: KaraokeSession;
  tag: KaraokeTag;
  onTagChange: (tag: KaraokeTag) => void;
  onMark: () => void;
  onUndo: () => void;
  onApply: () => void;
  onCancel: () => void;
};

/** Override blocks are hidden here, so the chips show only the words being timed. */
const toWord = (word: string): string => word.replace(/\{[^}]*\}/g, "");

/** Replaces the text box while karaoke timing is running. Each chip is one syllable, with its \k value once marked. */
export const KaraokePanel = ({
  session,
  tag,
  onTagChange,
  onMark,
  onUndo,
  onApply,
  onCancel,
}: KaraokePanelProps) => {
  const { split, marks, lineStartMs } = session;
  const total = split.syllables.length;
  const done = marks.length === total;
  const durations = syllableDurationsMs(lineStartMs, marks);

  return (
    <Stack className="karaoke-panel" gap="xs">
      <Group gap="xs" wrap="wrap" aria-label="Karaoke syllables">
        {split.syllables.map((syllable, i) => {
          const active = i === marks.length;
          const marked = i < marks.length;
          return (
            <Stack key={i} gap={2} align="center">
              <Badge
                size="lg"
                radius="sm"
                variant={active ? "filled" : marked ? "light" : "outline"}
                color={active ? "blue" : marked ? "teal" : "gray"}
              >
                {toWord(syllable.word)}
              </Badge>
              <Text size="xs" c="dimmed">
                {marked ? `\\${tag}${Math.round(durations[i] / 10)}` : "-"}
              </Text>
            </Stack>
          );
        })}
      </Group>
      <Text size="xs" c="dimmed">
        {done
          ? "All syllables marked. Press Enter to apply the karaoke tags."
          : `Press Space at the end of each syllable (${marks.length} of ${total} marked).`}
      </Text>
      <Group gap="sm" wrap="wrap" justify="space-between">
        <SegmentedControl
          size="xs"
          aria-label="Karaoke tag"
          value={tag}
          onChange={(value) => onTagChange(value as KaraokeTag)}
          data={KARAOKE_TAGS.map((option) => ({
            value: option,
            label: `\\${option}`,
          }))}
        />
        <Group gap="xs">
          <Button size="xs" variant="default" onClick={onUndo}>
            Undo (Backspace)
          </Button>
          <Button size="xs" variant="default" onClick={onMark} disabled={done}>
            Mark (Space)
          </Button>
          <Button size="xs" variant="default" onClick={onCancel}>
            Cancel (Esc)
          </Button>
          <Button size="xs" onClick={onApply} disabled={!done}>
            Apply (Enter)
          </Button>
        </Group>
      </Group>
    </Stack>
  );
};
