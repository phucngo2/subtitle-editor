import { Waveform } from "../../../components/editor/Waveform";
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
}: TimelineGroupProps) => (
  <div className="editor-layout-wave" ref={timeline.waveWrapRef}>
    <Waveform
      hasMedia={media.mediaUrl !== null}
      peaks={media.peaks}
      durationMs={timeline.timelineMs}
      pxPerSecond={timeline.effectivePx}
      events={editing.events}
      selectedIds={editing.selectedSet}
      draggableId={
        editing.selectedIds.length === 1 ? editing.selectedIds[0] : null
      }
      currentMs={media.currentMs}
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
