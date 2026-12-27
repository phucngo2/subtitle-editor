import { Button, Group, Stack } from "@mantine/core";
import { Merge, Music, Scissors, SlidersHorizontal } from "lucide-react";
import { useEffect, useState } from "react";
import type { KaraokeTiming } from "../../utils/editor/karaoke";
import { KaraokeTimingBar, type SplitMode } from "./KaraokeTimingBar";

type KaraokeToolbarProps = {
  timing: KaraokeTiming | null;
  canStart: boolean;
  canMark: boolean;
  onStart: () => void;
  onOpenOptions: () => void;
  onPlayFromStart: () => void;
  onMark: () => void;
  onUndo: () => void;
  onSplitAt: (unit: number) => void;
  onJoinAt: (unit: number) => void;
  onApply: () => void;
  onCancel: () => void;
};

/**
 * Karaoke row under the waveform. The Karaoke button starts or stops timing the selected subtitle. Join and Split
 * switch the click mode for editing syllable boundaries. While a session runs, its timing controls appear below.
 * Options opens the karaoke dialog for splitting or clearing.
 */
export const KaraokeToolbar = ({
  timing,
  canStart,
  canMark,
  onStart,
  onOpenOptions,
  onPlayFromStart,
  onMark,
  onUndo,
  onSplitAt,
  onJoinAt,
  onApply,
  onCancel,
}: KaraokeToolbarProps) => {
  const active = timing !== null;
  const [splitMode, setSplitMode] = useState<SplitMode | null>(null);
  // Syllable boundaries can only change before the first mark.
  const editable = active && timing.ends.length === 0;
  const activeMode = editable ? splitMode : null;

  useEffect(() => {
    if (!active) setSplitMode(null);
  }, [active]);

  const toggleMode = (mode: SplitMode) =>
    setSplitMode(splitMode === mode ? null : mode);

  return (
    <Stack gap="xs" mt="md" aria-label="Karaoke">
      <Group gap="xs">
        <Button
          variant={active ? "filled" : "default"}
          leftSection={<Music size={16} />}
          aria-pressed={active}
          onClick={active ? onCancel : onStart}
          disabled={!active && !canStart}
        >
          Karaoke
        </Button>
        <Button
          variant={activeMode === "join" ? "filled" : "default"}
          leftSection={<Merge size={16} />}
          aria-pressed={activeMode === "join"}
          onClick={() => toggleMode("join")}
          disabled={!editable}
        >
          Join
        </Button>
        <Button
          variant={activeMode === "split" ? "filled" : "default"}
          leftSection={<Scissors size={16} />}
          aria-pressed={activeMode === "split"}
          onClick={() => toggleMode("split")}
          disabled={!editable}
        >
          Split
        </Button>
        <Button
          variant="default"
          leftSection={<SlidersHorizontal size={16} />}
          onClick={onOpenOptions}
        >
          Karaoke options
        </Button>
      </Group>
      {timing && (
        <KaraokeTimingBar
          timing={timing}
          canMark={canMark}
          activeMode={activeMode}
          onPlayFromStart={onPlayFromStart}
          onMark={onMark}
          onUndo={onUndo}
          onSplitAt={onSplitAt}
          onJoinAt={onJoinAt}
          onApply={onApply}
          onCancel={onCancel}
        />
      )}
    </Stack>
  );
};
