import { Stack, Switch } from "@mantine/core";
import { useAtom } from "jotai";
import { showKaraokeControlsAtom } from "@/modules/karaoke/state/karaoke";
import { SettingsCard } from "./SettingsCard";
import { SettingsGroup } from "./SettingsGroup";

export const KaraokeSettings = () => {
  const [karaokeControls, setKaraokeControls] = useAtom(
    showKaraokeControlsAtom,
  );

  return (
    <Stack gap="md">
      <SettingsCard
        title="Karaoke bar"
        description="Karaoke effects, bulk split and templates live in Edit → Karaoke."
      >
        <SettingsGroup
          title="Karaoke controls"
          description="Shows the Karaoke, Join, Split and Tap bar under the timeline. Hiding it also turns karaoke mode off."
          action={
            <Switch
              aria-label="Karaoke controls"
              checked={karaokeControls}
              onChange={(event) =>
                setKaraokeControls(event.currentTarget.checked)
              }
            />
          }
        />
      </SettingsCard>
    </Stack>
  );
};
