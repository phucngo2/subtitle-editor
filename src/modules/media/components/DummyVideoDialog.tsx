import {
  Button,
  ColorInput,
  Group,
  NumberInput,
  Select,
  TextInput,
} from "@mantine/core";
import { useAtomValue, useSetAtom } from "jotai";
import { useState } from "react";
import {
  dummyVideoAtom,
  pendingMediaFileAtom,
} from "@/modules/media/state/media";
import { scriptAtom } from "@/modules/ass/state/script";
import { dialogAtom } from "@/state/ui";
import { formatAssTimeMs } from "@/modules/ass/utils/ass";
import { createSilentWav } from "@/modules/media/utils/media";
import { parseTimeInput } from "@/modules/timeline/utils/timeline";
import {
  DialogContent,
  DialogFooter,
  DialogLayout,
} from "@/components/DialogLayout";
import { DUMMY_RESOLUTION_PRESETS } from "@/modules/media/config/media";

const MAX_DIMENSION = 7680;
/** The silent track costs about 29 MB per hour, so long dummies are capped. */
const MAX_DURATION_MS = 2 * 60 * 60 * 1000;
const DEFAULT_DURATION_MS = 30 * 60 * 1000;
/** Extra time after the last line, so the end of the script can still be timed. */
const TAIL_MS = 10_000;

/**
 * Opens a blank picture of a chosen size, length and color, like Aegisub's dummy video. It plays
 * a generated silent track, so timing and typesetting work without a video file.
 */
export const DummyVideoDialog = () => {
  const script = useAtomValue(scriptAtom);
  const setDialog = useSetAtom(dialogAtom);
  const setDummy = useSetAtom(dummyVideoAtom);
  const setPendingMedia = useSetAtom(pendingMediaFileAtom);
  const lastEnd = Math.max(0, ...script.events.map((event) => event.end));
  const [width, setWidth] = useState<number | string>(
    Number(script.info.PlayResX) || 1920,
  );
  const [height, setHeight] = useState<number | string>(
    Number(script.info.PlayResY) || 1080,
  );
  const [duration, setDuration] = useState(() =>
    formatAssTimeMs(
      Math.min(
        MAX_DURATION_MS,
        Math.max(DEFAULT_DURATION_MS, lastEnd + TAIL_MS),
      ),
    ),
  );
  const [color, setColor] = useState("#000000");

  const durationMs = parseTimeInput(duration);
  const durationError =
    durationMs === null || durationMs <= 0
      ? "Enter a length such as 0:30:00.00."
      : durationMs > MAX_DURATION_MS
        ? "Dummy videos can be up to 2 hours long."
        : null;
  const valid =
    typeof width === "number" &&
    typeof height === "number" &&
    width > 0 &&
    height > 0 &&
    !durationError;

  const open = () => {
    // The button is disabled while invalid; this check also narrows width, height and durationMs for TypeScript.
    if (
      !valid ||
      durationMs === null ||
      typeof width !== "number" ||
      typeof height !== "number"
    )
      return;
    const file = new File([createSilentWav(durationMs)], "Dummy video.wav", {
      type: "audio/wav",
    });
    setDummy({ file, width, height, color });
    setPendingMedia(file);
    setDialog(null);
  };

  return (
    <DialogLayout>
      <DialogContent>
        <Select
          label="Resolution preset"
          placeholder="Custom"
          data={DUMMY_RESOLUTION_PRESETS.map((preset) => preset.label)}
          value={
            DUMMY_RESOLUTION_PRESETS.find(
              (preset) => preset.width === width && preset.height === height,
            )?.label ?? null
          }
          onChange={(label) => {
            const preset = DUMMY_RESOLUTION_PRESETS.find(
              (p) => p.label === label,
            );
            if (!preset) return;
            setWidth(preset.width);
            setHeight(preset.height);
          }}
        />
        <Group grow>
          <NumberInput
            label="Width"
            min={1}
            max={MAX_DIMENSION}
            allowDecimal={false}
            allowNegative={false}
            value={width}
            onChange={setWidth}
          />
          <NumberInput
            label="Height"
            min={1}
            max={MAX_DIMENSION}
            allowDecimal={false}
            allowNegative={false}
            value={height}
            onChange={setHeight}
          />
        </Group>
        <TextInput
          label="Length"
          description="H:MM:SS.cc, up to 2 hours"
          value={duration}
          onChange={(e) => setDuration(e.currentTarget.value)}
          error={durationError}
          data-autofocus
        />
        <ColorInput
          label="Color"
          format="hex"
          value={color}
          onChange={setColor}
        />
      </DialogContent>
      <DialogFooter>
        <Button variant="default" onClick={() => setDialog(null)}>
          Cancel
        </Button>
        <Button onClick={open} disabled={!valid}>
          Open
        </Button>
      </DialogFooter>
    </DialogLayout>
  );
};
