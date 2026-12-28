import { Button, Group, Progress, Stack, Switch, Text } from "@mantine/core";
import { Download, RefreshCw } from "lucide-react";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { useEffect, useState } from "react";
import packageJson from "../../../../package.json";
import {
  latestVersionAtom,
  updateAvailableAtom,
  updateCheckEnabledAtom,
  updateInstallAtom,
} from "@/modules/update/state/update";
import { notify } from "@/helpers/notify";
import {
  canManageFfmpeg,
  downloadFfmpeg,
  type FfmpegProgress,
  type FfmpegStatus,
  getFfmpegStatus,
} from "@/modules/media/utils/ffmpeg";
import { checkForUpdate } from "@/modules/update/utils/update";
import { SettingsCard } from "./SettingsCard";
import { SettingsGroup } from "./SettingsGroup";

const describeFfmpeg = (status: FfmpegStatus): string => {
  if (status.downloaded)
    return `Downloaded in the app folder: ${status.ffmpegPath}`;
  if (status.ffmpegPath) return `Using system FFmpeg: ${status.ffmpegPath}`;
  return "FFmpeg not found. Download it to detect keyframes from video.";
};

const progressPercent = (progress: FfmpegProgress | null): number => {
  if (!progress) return 0;
  if (progress.stage === "done") return 100;
  if (progress.downloadedBytes && progress.totalBytes) {
    return Math.min(
      100,
      (progress.downloadedBytes / progress.totalBytes) * 100,
    );
  }
  return 0;
};

const FfmpegSettings = () => {
  const [status, setStatus] = useState<FfmpegStatus | null>(null);
  const [checking, setChecking] = useState(false);
  const [progress, setProgress] = useState<FfmpegProgress | null>(null);

  const checkStatus = async () => {
    setChecking(true);
    try {
      setStatus(await getFfmpegStatus());
    } catch (error) {
      notify(`Could not check FFmpeg: ${String(error)}`);
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    void checkStatus();
  }, []);

  const download = async () => {
    setProgress({ stage: "starting", downloadedBytes: null, totalBytes: null });
    try {
      setStatus(await downloadFfmpeg(setProgress));
      notify("FFmpeg downloaded.");
    } catch (error) {
      notify(`FFmpeg download failed: ${String(error)}`);
    } finally {
      setProgress(null);
    }
  };

  const downloading = progress !== null;

  return (
    <SettingsGroup
      title="FFmpeg"
      description="FFmpeg is used to detect keyframes from video on desktop. Downloads come from the official static builds and are stored in the app folder."
      action={
        <Group gap="xs" wrap="nowrap">
          <Button
            variant="default"
            loading={checking && !downloading}
            disabled={downloading}
            onClick={checkStatus}
            leftSection={<RefreshCw size={16} aria-hidden="true" />}
          >
            Check
          </Button>
          <Button
            loading={downloading}
            onClick={download}
            leftSection={<Download size={16} aria-hidden="true" />}
          >
            Download
          </Button>
        </Group>
      }
    >
      {status && (
        <Text size="sm" c="dimmed" style={{ wordBreak: "break-all" }}>
          {describeFfmpeg(status)}
        </Text>
      )}
      {downloading && (
        <Progress
          value={progressPercent(progress)}
          animated={progress.stage !== "done"}
          aria-label="FFmpeg download progress"
        />
      )}
    </SettingsGroup>
  );
};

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
    <Stack gap="md">
      <SettingsCard title="Version">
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
      </SettingsCard>
      {canManageFfmpeg() && (
        <SettingsCard title="Desktop tools">
          <FfmpegSettings />
        </SettingsCard>
      )}
    </Stack>
  );
};
