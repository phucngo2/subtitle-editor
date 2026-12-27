import { SubtitlePreview } from "../../../components/editor/SubtitlePreview";
import { MediaControls } from "../../../components/editor/MediaControls";
import { useAtomValue } from "jotai";
import { scriptAtom } from "../../../state/script";
import type { MediaPlayback } from "../hooks/useMediaPlayback";
import type { SubtitleEditing } from "../hooks/useSubtitleEditing";

type MediaPlayerGroupProps = {
  media: MediaPlayback;
  editing: SubtitleEditing;
};

/** Media Player group: video frame with subtitle preview and transport controls. */
export const MediaPlayerGroup = ({ media, editing }: MediaPlayerGroupProps) => {
  const script = useAtomValue(scriptAtom);
  const { mediaRef, mediaUrl, mediaDurationMs } = media;

  return (
    <div className="editor-layout-video">
      {/* The subtitle canvas is positioned against the video's offset, so both share this frame. */}
      <div className="editor-media-frame">
        {mediaUrl ? (
          <video
            ref={mediaRef}
            className="editor-media"
            src={mediaUrl}
            playsInline
            onClick={media.togglePlayback}
            onLoadedMetadata={(e) =>
              media.handleLoadedMetadata(e.currentTarget)
            }
            onTimeUpdate={(e) => media.handleTimeUpdate(e.currentTarget)}
          />
        ) : (
          <div className="editor-media-placeholder">
            Open a video or audio file to preview it here.
          </div>
        )}
        {mediaUrl && (
          <SubtitlePreview
            videoRef={mediaRef}
            source={mediaUrl}
            script={script}
          />
        )}
      </div>
      {mediaUrl && (
        <MediaControls
          videoRef={mediaRef}
          source={mediaUrl}
          durationMs={mediaDurationMs}
          canPlayCurrent={editing.activeItem !== null}
          canPlayNext={editing.canPlayNext}
          onSeek={media.seek}
          onTogglePlay={media.togglePlayback}
          onStepFrame={media.stepFrameBy}
          onPlayCurrent={editing.playCurrent}
          canPlaySelection={editing.selectedIds.length > 0}
          onPlayNext={editing.playNext}
          onPlaySelection={editing.playSelection}
          onPlaySelectionToEnd={editing.playSelectionToEnd}
          onInsertHere={editing.addSubtitle}
        />
      )}
    </div>
  );
};
