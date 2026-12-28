import { Stack, Switch } from "@mantine/core";
import { useAtom } from "jotai";
import {
  autosaveEnabledAtom,
  autosaveIntervalAtom,
} from "@/modules/settings/state/preferences";
import { PreferenceNumber } from "./PreferenceNumber";
import { SettingsCard } from "./SettingsCard";
import { SettingsGroup } from "./SettingsGroup";

export const BackupSettings = () => {
  const [enabled, setEnabled] = useAtom(autosaveEnabledAtom);
  return (
    <Stack gap="md">
      <SettingsCard title="Recovery">
        <SettingsGroup
          title="Autosave"
          description="Periodically save a recovery copy in this device's local storage. Turning this off keeps any existing recovery copy."
          action={
            <Switch
              aria-label="Autosave"
              checked={enabled}
              onChange={(event) => setEnabled(event.currentTarget.checked)}
            />
          }
        />
        <PreferenceNumber
          atom={autosaveIntervalAtom}
          label="Autosave interval"
          min={10}
          max={86400}
          suffix=" seconds"
        />
      </SettingsCard>
    </Stack>
  );
};
