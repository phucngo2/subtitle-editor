import { useAtom, useAtomValue } from "jotai";
import { useMemo } from "react";
import { frameRateAtom } from "@/modules/timeline/state/frameRate";
import { frameTimesAtom } from "@/modules/media/state/frameTimes";
import {
  karaokeModeAtom,
  showKaraokeControlsAtom,
} from "@/modules/karaoke/state/karaoke";
import { KaraokeBar } from "@/modules/karaoke/components/KaraokeBar";
import {
  normalizeRulerDivisions,
  rulerDivisionsAtom,
  showSpectrumAtom,
  showWaveformAtom,
} from "@/modules/timeline/state/timelineDisplay";
import { Waveform, type WaveformKaraoke } from "./Waveform";
import {
  hasKaraoke,
  parseKaraoke,
  serializeKaraoke,
  setSyllableBoundary,
  syllableTimes,
  visibleText,
} from "@/modules/karaoke/utils/karaoke";
import {
  fitSpectrumToDuration,
  SPECTRUM_COLUMNS_PER_SECOND,
} from "@/modules/timeline/utils/spectrum";
import {
  fitPeaksToDuration,
  PEAKS_PER_SECOND,
} from "@/modules/timeline/utils/timeline";
import type { MediaPlayback } from "@/modules/media/hooks/useMediaPlayback";
import type { SubtitleEditing } from "@/modules/editor/hooks/useSubtitleEditing";
import type { KaraokeTap } from "@/modules/karaoke/hooks/useKaraokeTap";
import type { Timeline } from "@/modules/timeline/hooks/useTimeline";

type TimelineGroupProps = {
  media: MediaPlayback;
  editing: SubtitleEditing;
  timeline: Timeline;
  tap: KaraokeTap;
};

/** Timeline Waveform group: waveform with draggable subtitle blocks and zoom. */
export const TimelineGroup = ({
  media,
  editing,
  timeline,
  tap,
}: TimelineGroupProps) => {
  const frameRate = useAtomValue(frameRateAtom);
  const frameTimes = useAtomValue(frameTimesAtom);
  const showWaveform = useAtomValue(showWaveformAtom);
  const showSpectrum = useAtomValue(showSpectrumAtom);
  const [karaokeOn, setKaraokeMode] = useAtom(karaokeModeAtom);
  const showKaraokeControls = useAtomValue(showKaraokeControlsAtom);
  const karaokeMode = karaokeOn && showKaraokeControls;
  const rulerDivisions = normalizeRulerDivisions(
    useAtomValue(rulerDivisionsAtom),
  );
  const peaksPerSecond =
    media.analysisRates?.peaksPerSecond ?? PEAKS_PER_SECOND;
  const spectrumColumnsPerSecond =
    media.analysisRates?.spectrumColumnsPerSecond ??
    SPECTRUM_COLUMNS_PER_SECOND;
  // Peaks follow the media length so waveform time lines up with the ruler and blocks.
  const peaks = useMemo(
    () =>
      media.peaks &&
      fitPeaksToDuration(media.peaks, media.mediaDurationMs, peaksPerSecond),
    [media.peaks, media.mediaDurationMs, peaksPerSecond],
  );
  const spectrum = useMemo(
    () =>
      media.spectrum &&
      fitSpectrumToDuration(
        media.spectrum,
        media.mediaDurationMs,
        spectrumColumnsPerSecond,
      ),
    [media.spectrum, media.mediaDurationMs, spectrumColumnsPerSecond],
  );
  // Karaoke mode works on one selected line at a time, like Aegisub.
  const karaokeItem =
    karaokeMode && editing.selectedIds.length === 1 ? editing.activeItem : null;
  let karaoke: WaveformKaraoke | null = null;
  if (karaokeItem && hasKaraoke(karaokeItem.text)) {
    const line = parseKaraoke(karaokeItem.text);
    const times = syllableTimes(line);
    const range = (index: number) => ({
      start: karaokeItem.start + times[index].start,
      end: karaokeItem.start + times[index].end,
    });
    karaoke = {
      syllables: line.syllables.map((syl, index) => ({
        ...range(index),
        text: visibleText(syl.text).replace(/[|｜].*$/, ""),
      })),
      onBoundaryChange: (index, ms, gestureKey) =>
        editing.patchSubtitle(
          karaokeItem.id,
          {
            text: serializeKaraoke(
              setSyllableBoundary(line, index, (ms - karaokeItem.start) / 10),
            ),
          },
          gestureKey,
        ),
      onPlaySyllable: (index) => media.playSubtitle(range(index)),
    };
  }

  return (
    <div className="editor-layout-wave" ref={timeline.waveWrapRef}>
      <Waveform
        hasMedia={media.mediaUrl !== null}
        peaks={peaks}
        spectrum={spectrum}
        peaksPerSecond={peaksPerSecond}
        spectrumColumnsPerSecond={spectrumColumnsPerSecond}
        showWaveform={showWaveform}
        showSpectrum={showSpectrum}
        durationMs={timeline.timelineMs}
        pxPerSecond={timeline.effectivePx}
        rulerDivisions={rulerDivisions}
        frameRate={frameRate}
        frameTimes={frameTimes}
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
        karaoke={karaoke}
      />
      {showKaraokeControls && (
        <KaraokeBar
          enabled={karaokeMode}
          onToggle={() => setKaraokeMode((value) => !value)}
          item={karaokeItem}
          onCommit={(text, coalesceKey) =>
            karaokeItem &&
            editing.patchSubtitle(karaokeItem.id, { text }, coalesceKey ?? null)
          }
          onPlay={media.playSubtitle}
          tap={tap}
          canTap={media.mediaUrl !== null}
        />
      )}
    </div>
  );
};
