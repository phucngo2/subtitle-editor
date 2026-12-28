import { Button, Group, Stack, Switch, Text } from "@mantine/core";
import { useAtom } from "jotai";
import { useRef } from "react";
import { notify } from "@/helpers/notify";
import { saveTextFile } from "@/modules/ass/utils/fileExport";
import {
  autosaveEnabledAtom,
  autosaveIntervalAtom,
} from "@/modules/settings/state/preferences";
import {
  exportSettings,
  importSettings,
} from "@/modules/settings/utils/settingsFile";
import { PreferenceNumber } from "./PreferenceNumber";
import { SettingsCard } from "./SettingsCard";
import { SettingsGroup } from "./SettingsGroup";

const SETTINGS_FILE_NAME = "subtitle-editor-settings.json";

export const BackupSettings = () => {
  const [enabled, setEnabled] = useAtom(autosaveEnabledAtom);
  const fileInput = useRef<HTMLInputElement>(null);

  const exportAll = async () => {
    const saved = await saveTextFile(
      SETTINGS_FILE_NAME,
      exportSettings(),
      "json",
    );
    if (saved) notify("Settings exported.");
  };

  const importAll = async (file: File) => {
    try {
      const count = importSettings(await file.text());
      notify(`Imported ${count} settings. Reloading…`);
      // Settings are read when the app starts, so reload to apply them.
      window.location.reload();
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not import.");
    }
  };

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
      <SettingsCard
        title="Settings file"
        description="Importing replaces the current settings and reloads the app. Projects and style libraries are not included."
      >
        <Group>
          <Button variant="default" onClick={exportAll}>
            Export settings
          </Button>
          <Button variant="default" onClick={() => fileInput.current?.click()}>
            Import settings
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            hidden
            aria-label="Settings file"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) void importAll(file);
            }}
          />
        </Group>
        <Text size="sm" c="dimmed">
          Reset all restores defaults.
        </Text>
      </SettingsCard>
    </Stack>
  );
};
