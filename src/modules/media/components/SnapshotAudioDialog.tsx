import { Button, Group, Stack, Text } from "@mantine/core";
import { useAtomValue, useSetAtom } from "jotai";
import { useState } from "react";
import {
  DialogContent,
  DialogFooter,
  DialogLayout,
} from "@/components/DialogLayout";
import { getPlayheadMs } from "@/modules/timeline/state/playhead";
import { hardwareDecodingAtom } from "@/modules/settings/state/preferences";
import { dialogAtom } from "@/state/ui";
import {
  canExportMedia,
  extractAudio,
  exportSnapshot,
  pickAudioPath,
  pickMediaSource,
  pickSnapshotPath,
} from "@/modules/media/utils/exportMedia";

type Status = { text: string; error: boolean } | null;

const formatTime = (ms: number): string => {
  const totalSeconds = ms / 1000;
  const minutes = Math.floor(totalSeconds / 60);
  return `${minutes}:${(totalSeconds % 60).toFixed(3).padStart(6, "0")}`;
};

/** Saves a frame at the playhead or the audio track of a video file, using the desktop app's ffmpeg. */
export const SnapshotAudioDialog = () => {
  const setDialog = useSetAtom(dialogAtom);
  const hardwareDecoding = useAtomValue(hardwareDecodingAtom);
  const [source, setSource] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  const run = async (action: (path: string) => Promise<string | null>) => {
    setBusy(true);
    try {
      const path = source ?? (await pickMediaSource());
      if (!path) return;
      setSource(path);
      const done = await action(path);
      if (done) setStatus({ text: `Saved ${done}`, error: false });
    } catch (error) {
      setStatus({ text: String(error), error: true });
    } finally {
      setBusy(false);
    }
  };

  const saveSnapshot = () => {
    const timeMs = getPlayheadMs();
    return run(async (path) => {
      const output = await pickSnapshotPath();
      if (!output) return null;
      await exportSnapshot(path, timeMs, output, hardwareDecoding);
      return output;
    });
  };

  const saveAudio = () =>
    run(async (path) => {
      const output = await pickAudioPath();
      if (!output) return null;
      await extractAudio(path, output);
      return output;
    });

  return (
    <DialogLayout>
      <DialogContent>
        <Stack gap="md">
          <Text size="sm" c="dimmed">
            Save the video frame at the playhead as an image, or save the audio
            track as a separate file. Both use the FFmpeg tools from Settings.
          </Text>
          <Text size="sm">
            Source:{" "}
            {source ?? "No video chosen yet. You will be asked when you save."}
          </Text>
          <Text size="sm">Playhead: {formatTime(getPlayheadMs())}</Text>
          {status && (
            <Text size="sm" c={status.error ? "red" : "dimmed"}>
              {status.text}
            </Text>
          )}
        </Stack>
      </DialogContent>
      <DialogFooter>
        <Group gap="sm">
          <Button
            variant="default"
            loading={busy}
            disabled={!canExportMedia()}
            onClick={saveAudio}
          >
            Save audio
          </Button>
          <Button
            loading={busy}
            disabled={!canExportMedia()}
            onClick={saveSnapshot}
          >
            Save snapshot
          </Button>
        </Group>
        <Button variant="subtle" onClick={() => setDialog(null)}>
          Done
        </Button>
      </DialogFooter>
    </DialogLayout>
  );
};
