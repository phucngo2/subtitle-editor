import { Paper, SegmentedControl, Stack, Switch, Text } from "@mantine/core";
import { useAtom } from "jotai";
import {
  DEFAULT_RULER_DIVISIONS,
  normalizeRulerDivisions,
  RULER_DIVISION_OPTIONS,
  rulerDivisionsAtom,
  showSpectrumAtom,
  showWaveformAtom,
} from "../../../state/timelineDisplay";

export const TimelineSettings = () => {
  const [waveform, setWaveform] = useAtom(showWaveformAtom);
  const [spectrum, setSpectrum] = useAtom(showSpectrumAtom);
  const [rulerDivisions, setRulerDivisions] = useAtom(rulerDivisionsAtom);

  return (
    <Paper withBorder p="md" radius="md">
      <Stack gap="md">
        <Switch
          label="Show waveform"
          description="Draws the audio waveform in the timeline."
          checked={waveform}
          onChange={(event) => setWaveform(event.currentTarget.checked)}
        />
        <Switch
          label="Show spectrum"
          description="Draws the frequency spectrum behind the waveform. Louder frequencies are brighter."
          checked={spectrum}
          onChange={(event) => setSpectrum(event.currentTarget.checked)}
        />
        <Stack gap={4}>
          <Text size="sm" fw={500}>
            Ruler ticks per label
          </Text>
          <Text size="xs" c="dimmed">
            Number of tick intervals between two ruler labels (default{" "}
            {DEFAULT_RULER_DIVISIONS}).
          </Text>
          <SegmentedControl
            aria-label="Ruler ticks per label"
            value={String(normalizeRulerDivisions(rulerDivisions))}
            onChange={(value) => setRulerDivisions(Number(value))}
            data={RULER_DIVISION_OPTIONS.map((option) => ({
              value: String(option),
              label: String(option),
            }))}
          />
        </Stack>
      </Stack>
    </Paper>
  );
};
