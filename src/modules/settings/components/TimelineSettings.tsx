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
import {
  showInactiveLinesAtom,
  waveformAppearanceAtom,
  wheelZoomAtom,
  spectrumQualityAtom,
} from "@/modules/settings/state/preferences";

export const TimelineSettings = () => {
  const [waveform, setWaveform] = useAtom(showWaveformAtom);
  const [spectrum, setSpectrum] = useAtom(showSpectrumAtom);
  const [rulerDivisions, setRulerDivisions] = useAtom(rulerDivisionsAtom);
  const [autoScroll, setAutoScroll] = useAtom(autoScrollAtom);
  const [autoPlay, setAutoPlay] = useAtom(autoPlayOnCommitAtom);
  const [wheelZoom, setWheelZoom] = useAtom(wheelZoomAtom);
  const [showInactive, setShowInactive] = useAtom(showInactiveLinesAtom);
  const [appearance, setAppearance] = useAtom(waveformAppearanceAtom);
  const [quality, setQuality] = useAtom(spectrumQualityAtom);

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
        <SettingsGroup title="Waveform appearance">
          <SegmentedControl
            aria-label="Waveform appearance"
            value={appearance}
            onChange={(value) => {
              if (value === "neutral" || value === "accent")
                setAppearance(value);
            }}
            data={[
              { value: "neutral", label: "Neutral" },
              { value: "accent", label: "Accent" },
            ]}
          />
        </SettingsGroup>
        <SettingsGroup
          title="Spectrum quality"
          description="Controls time detail and processing cost. Applies when media is next opened."
        >
          <SegmentedControl
            aria-label="Spectrum quality"
            value={String(quality)}
            onChange={(value) => {
              const next = Number(value);
              if ([15, 30, 60].includes(next)) setQuality(next);
            }}
            data={[
              { value: "15", label: "Low" },
              { value: "30", label: "Standard" },
              { value: "60", label: "High" },
            ]}
          />
        </SettingsGroup>
        <SettingsGroup
          title="Inactive subtitle blocks"
          description="Show unselected subtitle blocks on the timeline. Hidden blocks remain snapping targets."
          action={
            <Switch
              aria-label="Inactive subtitle blocks"
              checked={showInactive}
              onChange={(event) => setShowInactive(event.currentTarget.checked)}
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
          title="Wheel zoom"
          description="When Wheel is selected, hold Shift and use the wheel to scroll the timeline."
        >
          <SegmentedControl
            aria-label="Wheel zoom"
            value={wheelZoom}
            onChange={(value) => {
              if (value === "modifier" || value === "wheel" || value === "off")
                setWheelZoom(value);
            }}
            data={[
              { value: "modifier", label: "Ctrl/Cmd + wheel" },
              { value: "wheel", label: "Wheel" },
              { value: "off", label: "Off" },
            ]}
          />
        </SettingsGroup>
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
