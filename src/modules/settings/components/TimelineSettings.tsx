import { SegmentedControl, Stack, Switch } from "@mantine/core";
import { useAtom } from "jotai";
import {
  autoPlayOnCommitAtom,
  autoScrollAtom,
  normalizeRulerDivisions,
  rulerDivisionsAtom,
  showSpectrumAtom,
  showWaveformAtom,
} from "@/modules/timeline/state/timelineDisplay";
import {
  DEFAULT_RULER_DIVISIONS,
  RULER_DIVISION_OPTIONS,
} from "@/modules/timeline/config/timeline";
import { SettingsCard } from "./SettingsCard";
import { SettingsGroup } from "./SettingsGroup";

export const TimelineSettings = () => {
  const [waveform, setWaveform] = useAtom(showWaveformAtom);
  const [spectrum, setSpectrum] = useAtom(showSpectrumAtom);
  const [rulerDivisions, setRulerDivisions] = useAtom(rulerDivisionsAtom);
  const [autoScroll, setAutoScroll] = useAtom(autoScrollAtom);
  const [autoPlay, setAutoPlay] = useAtom(autoPlayOnCommitAtom);

  return (
    <Stack gap="md">
      <SettingsCard title="Display">
        <SettingsGroup
          title="Waveform"
          description="Draws the audio waveform in the timeline."
          action={
            <Switch
              aria-label="Waveform"
              checked={waveform}
              onChange={(event) => setWaveform(event.currentTarget.checked)}
            />
          }
        />
        <SettingsGroup
          title="Spectrum"
          description="Draws the frequency spectrum behind the waveform. Louder frequencies are brighter."
          action={
            <Switch
              aria-label="Spectrum"
              checked={spectrum}
              onChange={(event) => setSpectrum(event.currentTarget.checked)}
            />
          }
        />
        <SettingsGroup
          title="Ruler ticks per label"
          description={`Number of tick intervals between two ruler labels (default ${DEFAULT_RULER_DIVISIONS}).`}
        >
          <SegmentedControl
            aria-label="Ruler ticks per label"
            value={String(normalizeRulerDivisions(rulerDivisions))}
            onChange={(value) => setRulerDivisions(Number(value))}
            data={RULER_DIVISION_OPTIONS.map((option) => ({
              value: String(option),
              label: String(option),
            }))}
          />
        </SettingsGroup>
      </SettingsCard>
      <SettingsCard title="Playback and timing">
        <SettingsGroup
          title="Auto-scroll"
          description="Keeps the playhead in view. The timeline pages along during playback, and the list follows the line being played."
          action={
            <Switch
              aria-label="Auto-scroll"
              checked={autoScroll}
              onChange={(event) => setAutoScroll(event.currentTarget.checked)}
            />
          }
        />
        <SettingsGroup
          title="Play line on commit"
          description="Commit and go to next line (G) plays the next line. Q, W, E and D preview 500 ms around the line's edges."
          action={
            <Switch
              aria-label="Play line on commit"
              checked={autoPlay}
              onChange={(event) => setAutoPlay(event.currentTarget.checked)}
            />
          }
        />
      </SettingsCard>
    </Stack>
  );
};
