import { Button, FileButton, Group, Stack, Text } from "@mantine/core";
import { useAtom, useSetAtom } from "jotai";
import { useState } from "react";
import { frameTimesAtom } from "@/modules/media/state/frameTimes";
import { dialogAtom } from "@/state/ui";
import {
  canDetectFrameTimes,
  detectFrameTimesFromVideo,
  parseTimecodes,
} from "@/modules/media/utils/frameTimes";
import {
  DialogContent,
  DialogFooter,
  DialogLayout,
} from "@/components/DialogLayout";

type Status = { text: string; error: boolean } | null;

/** Loads per-frame times for variable-frame-rate video, so frame stepping lands on real frames. */
export const FrameTimesDialog = () => {
  const [frameTimes, setFrameTimes] = useAtom(frameTimesAtom);
  const setDialog = useSetAtom(dialogAtom);
  const [status, setStatus] = useState<Status>(null);
  const [detecting, setDetecting] = useState(false);

  const importFile = async (file: File | null) => {
    if (!file) return;
    const { times, skipped } = parseTimecodes(await file.text());
    setFrameTimes(times);
    setStatus({
      text:
        skipped > 0
          ? `Loaded ${times.length} frame times. Skipped ${skipped} invalid lines.`
          : `Loaded ${times.length} frame times.`,
      error: false,
    });
  };

  const detectFromVideo = async () => {
    setDetecting(true);
    try {
      const times = await detectFrameTimesFromVideo();
      if (times === null) return;
      setFrameTimes(times);
      setStatus({ text: `Read ${times.length} frame times.`, error: false });
    } catch (error) {
      setStatus({ text: String(error), error: true });
    } finally {
      setDetecting(false);
    }
  };

  return (
    <DialogLayout>
      <DialogContent>
        <Stack gap="md">
          <Text size="sm" c="dimmed">
            Use this for variable-frame-rate video. Frame stepping then moves
            between the real frame times instead of a fixed grid. Import an
            Aegisub timecodes file (one time in milliseconds per line) or read
            the times from the video on desktop. Load the times after opening
            the video, because opening a new video clears them.
          </Text>
          <Group justify="space-between">
            <FileButton accept=".txt,.tmcd,text/plain" onChange={importFile}>
              {(props) => <Button {...props}>Import timecodes</Button>}
            </FileButton>
            {canDetectFrameTimes() && (
              <Button
                variant="default"
                loading={detecting}
                onClick={detectFromVideo}
              >
                Read from video
              </Button>
            )}
          </Group>
          <Text size="sm">{frameTimes.length} frame times loaded</Text>
          {status && (
            <Text size="sm" c={status.error ? "red" : "dimmed"}>
              {status.text}
            </Text>
          )}
        </Stack>
      </DialogContent>
      <DialogFooter>
        <Button
          variant="default"
          color="red"
          disabled={frameTimes.length === 0}
          onClick={() => {
            setFrameTimes([]);
            setStatus(null);
          }}
        >
          Clear frame times
        </Button>
        <Button onClick={() => setDialog(null)}>Done</Button>
      </DialogFooter>
    </DialogLayout>
  );
};
