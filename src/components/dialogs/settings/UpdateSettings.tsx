import { Button, Group, Stack, Switch, Text } from "@mantine/core";
import { RefreshCw } from "lucide-react";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { useState } from "react";
import packageJson from "../../../../package.json";
import {
  latestVersionAtom,
  updateAvailableAtom,
  updateCheckEnabledAtom,
  updateInstallAtom,
} from "../../../state/update";
import { notify } from "../../../utils/notify";
import { checkForUpdate } from "../../../utils/update";
import { SettingsGroup } from "./SettingsGroup";

export const UpdateSettings = () => {
  const [enabled, setEnabled] = useAtom(updateCheckEnabledAtom);
  const latestVersion = useAtomValue(latestVersionAtom);
  const setLatestVersion = useSetAtom(latestVersionAtom);
  const hasUpdate = useAtomValue(updateAvailableAtom);
  const installer = useAtomValue(updateInstallAtom);
  const setInstall = useSetAtom(updateInstallAtom);
  const [checking, setChecking] = useState(false);
  const [checked, setChecked] = useState(false);
  const [installing, setInstalling] = useState(false);

  const checkNow = async () => {
    setChecking(true);
    const update = await checkForUpdate();
    setLatestVersion(update?.version ?? null);
    setInstall(update?.install ? { install: update.install } : null);
    setChecked(true);
    setChecking(false);
  };

  const installUpdate = async () => {
    if (!installer) return;
    setInstalling(true);
    try {
      await installer.install();
    } catch {
      notify("Update failed. Please try again later.");
      setInstalling(false);
    }
  };

  const status = hasUpdate
    ? `Version ${latestVersion} is available.`
    : checked
      ? "You're up to date."
      : null;

  return (
    <Stack gap="lg">
      <SettingsGroup
        title="Check for updates"
        action={
          <Group gap="xs" wrap="nowrap">
            {hasUpdate && installer && (
              <Button loading={installing} onClick={installUpdate}>
                Install update
              </Button>
            )}
            <Button
              variant="default"
              loading={checking}
              onClick={checkNow}
              leftSection={<RefreshCw size={16} aria-hidden="true" />}
            >
              Check for updates
            </Button>
          </Group>
        }
      >
        <Text size="sm" c="dimmed">
          Version {packageJson.version}
        </Text>
        {status && (
          <Text
            size="sm"
            c={hasUpdate ? "red" : "dimmed"}
            fw={hasUpdate ? 600 : undefined}
          >
            {status}
          </Text>
        )}
      </SettingsGroup>

      <SettingsGroup
        title="Automatic checks"
        description="Checks GitHub for a newer release when the app starts. Web never checks."
        action={
          <Switch
            aria-label="Automatic checks"
            checked={enabled}
            onChange={(event) => setEnabled(event.currentTarget.checked)}
          />
        }
      />
    </Stack>
  );
};
