import { msToPx } from "@/modules/timeline/utils/timeline";
import { usePlayheadMs } from "@/modules/timeline/state/playhead";

/**
 * Playhead line. It reads the playhead store itself, so playback ticks re-render only this line
 * and not the subtitle blocks.
 */
export const Playhead = ({ pxPerSecond }: { pxPerSecond: number }) => {
  const currentMs = usePlayheadMs();
  return (
    <div
      className="playhead"
      style={{ left: msToPx(currentMs, pxPerSecond) }}
    />
  );
};
