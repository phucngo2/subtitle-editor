import { SegmentedControl, Stack, Switch } from "@mantine/core";
import { useAtom } from "jotai";
import { snapToKeyframesAtom } from "@/modules/media/state/keyframes";
import {
  followingDurationAtom,
  leadInAtom,
  leadOutAtom,
  playheadSelectionAtom,
  preRollMsAtom,
  snapDistanceAtom,
  snapFramesAtom,
  snapLinesAtom,
  snapPlayheadAtom,
  subtitleDurationAtom,
} from "@/modules/settings/state/preferences";
import { PreferenceNumber } from "./PreferenceNumber";
import { SettingsCard } from "./SettingsCard";
import { SettingsGroup } from "./SettingsGroup";

export const TimingSettings = () => {
  const [frames, setFrames] = useAtom(snapFramesAtom);
  const [lines, setLines] = useAtom(snapLinesAtom);
  const [playhead, setPlayhead] = useAtom(snapPlayheadAtom);
  const [keyframes, setKeyframes] = useAtom(snapToKeyframesAtom);
  const [selectionMode, setSelectionMode] = useAtom(playheadSelectionAtom);
  return (
    <Stack gap="md">
      <SettingsCard title="Defaults">
        <PreferenceNumber
          atom={subtitleDurationAtom}
          label="New subtitle duration"
          min={1}
          max={3600000}
          suffix=" ms"
        />
        <PreferenceNumber
          atom={followingDurationAtom}
          label="Following subtitle duration"
          description="Used when inserting before or after a subtitle."
          min={1}
          max={3600000}
          suffix=" ms"
        />
        <PreferenceNumber
          atom={leadInAtom}
          label="Default lead in"
          min={0}
          max={3600000}
          suffix=" ms"
        />
        <PreferenceNumber
          atom={leadOutAtom}
          label="Default lead out"
          min={0}
          max={3600000}
          suffix=" ms"
        />
        <SettingsGroup
          title="Selection during playback"
          description="Preserve keeps the selected line while the playhead moves. Follow selects the line under the playhead as it moves, including while seeking."
        >
          <SegmentedControl
            aria-label="Selection during playback"
            value={selectionMode}
            onChange={(value) => {
              if (value === "preserve" || value === "follow")
                setSelectionMode(value);
            }}
            data={[
              { value: "preserve", label: "Preserve" },
              { value: "follow", label: "Follow playhead" },
            ]}
          />
        </SettingsGroup>
      </SettingsCard>
      <SettingsCard
        title="Playback"
        description="Applies to Play Line, Play Selection and Commit and Play."
      >
        <PreferenceNumber
          atom={preRollMsAtom}
          label="Pre-roll"
          description="Start playback this long before the subtitle starts."
          min={0}
          max={10000}
          suffix=" ms"
        />
      </SettingsCard>
      <SettingsCard
        title="Snapping"
        description="Hold Alt while dragging to bypass nearby targets."
      >
        <PreferenceNumber
          atom={snapDistanceAtom}
          label="Snap distance"
          min={0}
          max={100}
          suffix=" px"
        />
        <SettingsGroup
          title="Video frames"
          action={
            <Switch
              aria-label="Snap to video frames"
              checked={frames}
              onChange={(event) => setFrames(event.currentTarget.checked)}
            />
          }
        />
        <SettingsGroup
          title="Subtitle edges"
          action={
            <Switch
              aria-label="Snap to subtitle edges"
              checked={lines}
              onChange={(event) => setLines(event.currentTarget.checked)}
            />
          }
        />
        <SettingsGroup
          title="Playhead"
          action={
            <Switch
              aria-label="Snap to playhead"
              checked={playhead}
              onChange={(event) => setPlayhead(event.currentTarget.checked)}
            />
          }
        />
        <SettingsGroup
          title="Keyframes"
          description="Uses the same setting as the Keyframes dialog."
          action={
            <Switch
              aria-label="Snap to keyframes"
              checked={keyframes}
              onChange={(event) => setKeyframes(event.currentTarget.checked)}
            />
          }
        />
      </SettingsCard>
    </Stack>
  );
};
