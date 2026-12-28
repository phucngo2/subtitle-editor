import { Button, Group, SegmentedControl, Stack } from "@mantine/core";
import { useAtom, useSetAtom } from "jotai";
import { notify } from "@/helpers/notify";
import { clearHistoryAtom } from "@/modules/ass/state/script";
import { clearDecodedAudioCache } from "@/modules/media/utils/media";
import {
  historyLimitAtom,
  previewHeightLimitAtom,
  waveformDensityAtom,
} from "@/modules/settings/state/preferences";
import { PreferenceNumber } from "./PreferenceNumber";
import { SettingsCard } from "./SettingsCard";
import { SettingsGroup } from "./SettingsGroup";

export const AdvancedSettings = () => {
  const [density, setDensity] = useAtom(waveformDensityAtom);
  const clearHistory = useSetAtom(clearHistoryAtom);
  return (
    <Stack gap="md">
      <SettingsCard title="History">
        <PreferenceNumber
          atom={historyLimitAtom}
          label="Undo history limit"
          description="The limit is applied when the next edit is made."
          min={1}
          max={500}
        />
        <Group>
          <Button
            variant="default"
            onClick={() => {
              clearHistory();
              notify("Undo history cleared.");
            }}
          >
            Clear undo history
          </Button>
        </Group>
      </SettingsCard>
      <SettingsCard title="Caches">
        <SettingsGroup
          title="Decoded audio"
          description="Audio decoded for macros is kept so running a macro again is fast. Clearing it frees memory; the next macro decodes again. The waveform and thumbnails are not cached separately, so they are not affected."
        >
          <Group>
            <Button
              variant="default"
              onClick={() => {
                clearDecodedAudioCache();
                notify("Decoded audio cleared.");
              }}
            >
              Clear caches
            </Button>
          </Group>
        </SettingsGroup>
      </SettingsCard>

      <SettingsCard title="Preview performance">
        <PreferenceNumber
          atom={previewHeightLimitAtom}
          label="Preview resolution limit"
          description="Maximum physical height of the rendered subtitle preview."
          min={144}
          max={4320}
          suffix=" px"
        />
      </SettingsCard>
      <SettingsCard title="Audio analysis">
        <SettingsGroup
          title="Waveform sample density"
          description="More samples use more memory. Applies when media is next opened."
        >
          <SegmentedControl
            aria-label="Waveform sample density"
            value={String(density)}
            onChange={(value) => {
              const next = Number(value);
              if ([50, 100, 200].includes(next)) setDensity(next);
            }}
            data={[
              { value: "50", label: "Low" },
              { value: "100", label: "Standard" },
              { value: "200", label: "High" },
            ]}
          />
        </SettingsGroup>
      </SettingsCard>
    </Stack>
  );
};
