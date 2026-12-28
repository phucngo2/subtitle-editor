import { Button, FileButton, Group, Stack, Switch, Text } from "@mantine/core";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { useState } from "react";
import { frameRateAtom } from "@/modules/timeline/state/frameRate";
import {
  keyframesAtom,
  showKeyframesAtom,
  snapToKeyframesAtom,
} from "@/modules/media/state/keyframes";
import { dialogAtom } from "@/state/ui";
import { parseKeyframes } from "@/modules/media/utils/keyframes";
import {
  canDetectKeyframes,
  detectKeyframesFromVideo,
} from "@/modules/media/utils/keyframeDetection";
import {
  DialogContent,
  DialogFooter,
  DialogLayout,
} from "@/components/DialogLayout";

type Status = { text: string; error: boolean } | null;

/** Loads a keyframe list from a file or from a video, and sets how the timeline uses it. */
export const KeyframesDialog = () => {
  const [keyframes, setKeyframes] = useAtom(keyframesAtom);
  const [showKeyframes, setShowKeyframes] = useAtom(showKeyframesAtom);
  const [snap, setSnap] = useAtom(snapToKeyframesAtom);
  const frameRate = useAtomValue(frameRateAtom);
  const setDialog = useSetAtom(dialogAtom);
  const [status, setStatus] = useState<Status>(null);
  const [detecting, setDetecting] = useState(false);

  const importFile = async (file: File | null) => {
    if (!file) return;
    const { times, skipped } = parseKeyframes(await file.text(), frameRate);
    setKeyframes(times);
    setStatus({
      text:
        skipped > 0
          ? `Loaded ${times.length} keyframes. Skipped ${skipped} invalid lines.`
          : `Loaded ${times.length} keyframes.`,
      error: false,
    });
  };

  const detectFromVideo = async () => {
    setDetecting(true);
    try {
      const times = await detectKeyframesFromVideo();
      if (times === null) return;
      setKeyframes(times);
      setStatus({ text: `Detected ${times.length} keyframes.`, error: false });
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
            Import a text file with one frame number per line. Blank lines and
            lines starting with # are ignored. Frames are converted to time with
            the frame rate set in the toolbar ({frameRate} fps).
          </Text>
          <Group justify="space-between">
            <FileButton accept=".txt,text/plain" onChange={importFile}>
              {(props) => <Button {...props}>Import keyframes</Button>}
            </FileButton>
            {canDetectKeyframes() && (
              <Button
                variant="default"
                loading={detecting}
                onClick={detectFromVideo}
              >
                Detect from video
              </Button>
            )}
          </Group>
          <Text size="sm">{keyframes.length} keyframes loaded</Text>
          {status && (
            <Text size="sm" c={status.error ? "red" : "dimmed"}>
              {status.text}
            </Text>
          )}
          <Switch
            label="Show keyframes on the timeline"
            checked={showKeyframes}
            onChange={(event) => setShowKeyframes(event.currentTarget.checked)}
          />
          <Switch
            label="Snap subtitle edges to keyframes"
            checked={snap}
            onChange={(event) => setSnap(event.currentTarget.checked)}
          />
        </Stack>
      </DialogContent>
      <DialogFooter>
        <Button
          variant="default"
          color="red"
          disabled={keyframes.length === 0}
          onClick={() => {
            setKeyframes([]);
            setStatus(null);
          }}
        >
          Clear keyframes
        </Button>
        <Button onClick={() => setDialog(null)}>Done</Button>
      </DialogFooter>
    </DialogLayout>
  );
};
