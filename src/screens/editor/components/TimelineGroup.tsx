import { useAtomValue } from "jotai";
import { useMemo } from "react";
import { frameRateAtom } from "../../../state/frameRate";
import {
  normalizeRulerDivisions,
  rulerDivisionsAtom,
  showSpectrumAtom,
  showWaveformAtom,
} from "../../../state/timelineDisplay";
import { Waveform } from "../../../components/editor/Waveform";
import { fitSpectrumToDuration } from "../../../utils/editor/spectrum";
import {
  fitPeaksToDuration,
  PEAKS_PER_SECOND,
} from "../../../utils/editor/timeline";
import type { MediaPlayback } from "../hooks/useMediaPlayback";
import type { SubtitleEditing } from "../hooks/useSubtitleEditing";
import type { Timeline } from "../hooks/useTimeline";

type TimelineGroupProps = {
  media: MediaPlayback;
  editing: SubtitleEditing;
  timeline: Timeline;
};

/** Timeline Waveform group: waveform with draggable subtitle blocks and zoom. */
export const TimelineGroup = ({
  media,
  editing,
  timeline,
}: TimelineGroupProps) => {
  const frameRate = useAtomValue(frameRateAtom);
  const showWaveform = useAtomValue(showWaveformAtom);
  const showSpectrum = useAtomValue(showSpectrumAtom);
  const rulerDivisions = normalizeRulerDivisions(
    useAtomValue(rulerDivisionsAtom),
  );
  // Peaks follow the media length so waveform time lines up with the ruler and blocks.
  const peaks = useMemo(
    () =>
      media.peaks &&
      fitPeaksToDuration(media.peaks, media.mediaDurationMs, PEAKS_PER_SECOND),
    [media.peaks, media.mediaDurationMs],
  );
  const spectrum = useMemo(
    () =>
      media.spectrum &&
      fitSpectrumToDuration(media.spectrum, media.mediaDurationMs),
    [media.spectrum, media.mediaDurationMs],
  );
  return (
    <div className="editor-layout-wave" ref={timeline.waveWrapRef}>
      <Waveform
        hasMedia={media.mediaUrl !== null}
        peaks={peaks}
        spectrum={spectrum}
        showWaveform={showWaveform}
        showSpectrum={showSpectrum}
        durationMs={timeline.timelineMs}
        pxPerSecond={timeline.effectivePx}
        rulerDivisions={rulerDivisions}
        frameRate={frameRate}
        events={editing.events}
        selectedIds={editing.selectedSet}
        draggableId={
          editing.selectedIds.length === 1 ? editing.selectedIds[0] : null
        }
        onSeek={media.seek}
        onDraw={editing.drawSubtitle}
        onSelect={editing.selectSubtitle}
        onTimingChange={(id, start, end, gestureKey) =>
          editing.patchSubtitle(id, { start, end }, gestureKey)
        }
        onZoomBy={timeline.zoomBy}
      />
    </div>
  );
};
