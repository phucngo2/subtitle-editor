import { Loader, Table, Text } from "@mantine/core";
import { useAtomValue } from "jotai";
import { useEffect, useState } from "react";
import { DialogContent, DialogLayout } from "@/components/DialogLayout";
import { frameTimesAtom } from "@/modules/media/state/frameTimes";
import {
  loadedMediaFileAtom,
  videoAspectAtom,
  videoResolutionAtom,
} from "@/modules/media/state/media";
import { probeAudioFormat } from "@/modules/media/utils/media";

type AudioInfo = { sampleRate: number; channels: number } | "error";

const describeAspect = (width: number, height: number) => {
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const divisor = gcd(width, height);
  return `${width / divisor}:${height / divisor}`;
};

/**
 * Shows what the browser can report about the loaded media. Browsers do not expose the frame rate
 * or colorspace, so those come from detected frame times or are marked as unavailable.
 */
export const MediaPropertiesDialog = () => {
  const file = useAtomValue(loadedMediaFileAtom);
  const resolution = useAtomValue(videoResolutionAtom);
  const aspectOverride = useAtomValue(videoAspectAtom);
  const frameTimes = useAtomValue(frameTimesAtom);
  const [audio, setAudio] = useState<AudioInfo | null>(null);

  useEffect(() => {
    if (!file) return;
    let cancelled = false;
    probeAudioFormat(file)
      .then((info) => {
        if (!cancelled)
          setAudio({ sampleRate: info.sampleRate, channels: info.channels });
      })
      .catch(() => {
        if (!cancelled) setAudio("error");
      });
    return () => {
      cancelled = true;
    };
  }, [file]);

  if (!file) {
    return (
      <DialogLayout>
        <DialogContent>
          <Text size="sm">Open a media file to see its properties.</Text>
        </DialogContent>
      </DialogLayout>
    );
  }

  const frameRate =
    frameTimes.length > 1
      ? (frameTimes.length - 1) /
        ((frameTimes[frameTimes.length - 1] - frameTimes[0]) / 1000)
      : null;

  const rows: [string, string][] = [
    ["File", file.name],
    ["Type", file.type || "unknown"],
    ["Size", `${(file.size / 1024 / 1024).toFixed(1)} MB`],
    [
      "Resolution",
      resolution ? `${resolution.x} × ${resolution.y}` : "Audio only",
    ],
    [
      "Aspect ratio",
      resolution
        ? aspectOverride
          ? `${aspectOverride.toFixed(3)} (override)`
          : describeAspect(resolution.x, resolution.y)
        : "—",
    ],
    [
      "Frame rate",
      frameRate !== null
        ? `${frameRate.toFixed(3)} fps (from detected frame times)`
        : "Not detected. Run Frame Times to measure it.",
    ],
    ["Colorspace", "Not available in the browser"],
    [
      "Audio",
      audio === null
        ? ""
        : audio === "error"
          ? "Not readable (no audio track or unsupported format)"
          : `${audio.sampleRate} Hz, ${audio.channels} ${audio.channels === 1 ? "channel" : "channels"}`,
    ],
  ];

  return (
    <DialogLayout>
      <DialogContent>
        <Table withRowBorders>
          <Table.Tbody>
            {rows.map(([label, value]) => (
              <Table.Tr key={label}>
                <Table.Th w="34%">{label}</Table.Th>
                <Table.Td>
                  {label === "Audio" && audio === null ? (
                    <Loader size="xs" />
                  ) : (
                    value
                  )}
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </DialogContent>
    </DialogLayout>
  );
};
