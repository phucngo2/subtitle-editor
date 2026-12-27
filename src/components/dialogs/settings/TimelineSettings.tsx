import { SegmentedControl, Stack, Switch } from "@mantine/core";
import { useAtom } from "jotai";
import {
  DEFAULT_RULER_DIVISIONS,
  normalizeRulerDivisions,
  RULER_DIVISION_OPTIONS,
  rulerDivisionsAtom,
  showKaraokeAtom,
  showSpectrumAtom,
  showWaveformAtom,
} from "../../../state/timelineDisplay";
import { SettingsGroup } from "./SettingsGroup";

export const TimelineSettings = () => {
  const [waveform, setWaveform] = useAtom(showWaveformAtom);
  const [spectrum, setSpectrum] = useAtom(showSpectrumAtom);
  const [karaoke, setKaraoke] = useAtom(showKaraokeAtom);
  const [rulerDivisions, setRulerDivisions] = useAtom(rulerDivisionsAtom);

  return (
    <Stack gap="lg">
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
        title="Karaoke"
        description="Shows the karaoke row under the waveform, for timing syllables. Off by default."
        action={
          <Switch
            aria-label="Karaoke"
            checked={karaoke}
            onChange={(event) => setKaraoke(event.currentTarget.checked)}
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
    </Stack>
  );
};
