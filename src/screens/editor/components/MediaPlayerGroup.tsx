import { Badge } from "@mantine/core";
import { SubtitlePreview } from "../../../components/editor/SubtitlePreview";
import { MediaControls } from "../../../components/editor/MediaControls";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { useEffect, type MouseEvent } from "react";
import { pickedColorAtom, pickingColorAtom } from "../../../state/colorPicker";
import { dialogAtom } from "../../../state/ui";
import { videoResolutionAtom } from "../../../state/media";
import { scriptAtom } from "../../../state/script";
import { typesettingModeAtom } from "../../../state/typesetting";
import { sampleVideoColor } from "../../../utils/color/eyedropper";
import { TypesettingOverlay } from "../../../components/editor/TypesettingOverlay";
import type { MediaPlayback } from "../hooks/useMediaPlayback";
import type { SubtitleEditing } from "../hooks/useSubtitleEditing";

type MediaPlayerGroupProps = {
  media: MediaPlayback;
  editing: SubtitleEditing;
};

/** Media Player group: video frame with subtitle preview and transport controls. */
export const MediaPlayerGroup = ({ media, editing }: MediaPlayerGroupProps) => {
  const script = useAtomValue(scriptAtom);
  const [picking, setPicking] = useAtom(pickingColorAtom);
  const setPicked = useSetAtom(pickedColorAtom);
  const setDialog = useSetAtom(dialogAtom);
  const setVideoResolution = useSetAtom(videoResolutionAtom);
  const setScript = useSetAtom(scriptAtom);
  const typesetting = useAtomValue(typesettingModeAtom);
  const { mediaRef, mediaUrl, mediaDurationMs } = media;
  const activeItem = editing.activeItem;

  const commitActiveText = (text: string) => {
    if (!activeItem) return;
    setScript((s) => ({
      ...s,
      events: s.events.map((event) =>
        event.id === activeItem.id ? { ...event, text } : event,
      ),
    }));
  };

  // Escape cancels eyedropper mode and returns to the color picker.
  useEffect(() => {
    if (!picking) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setPicking(false);
      setDialog("colorPicker");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [picking, setPicking, setDialog]);

  const handleVideoClick = (event: MouseEvent<HTMLVideoElement>) => {
    if (!picking) {
      media.togglePlayback();
      return;
    }
    // Clicks in the letterbox sample nothing, so picking stays active.
    const hex = sampleVideoColor(
      event.currentTarget,
      event.clientX,
      event.clientY,
    );
    if (!hex) return;
    setPicked(hex);
    setPicking(false);
    setDialog("colorPicker");
  };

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
            style={picking ? { cursor: "crosshair" } : undefined}
            onClick={handleVideoClick}
            onLoadedMetadata={(e) => {
              const video = e.currentTarget;
              media.handleLoadedMetadata(video);
              // Audio-only files report 0×0, which leaves "From video" unavailable.
              setVideoResolution(
                video.videoWidth > 0 && video.videoHeight > 0
                  ? { x: video.videoWidth, y: video.videoHeight }
                  : null,
              );
            }}
            onTimeUpdate={(e) => media.handleTimeUpdate(e.currentTarget)}
          />
        ) : (
          <div className="editor-media-placeholder">
            Open a video or audio file to preview it here.
          </div>
        )}
        {mediaUrl && picking && (
          <Badge
            style={{ position: "absolute", top: 8, left: 8, zIndex: 5 }}
            variant="filled"
            tt="none"
          >
            Click the video to pick a color · Esc to cancel
          </Badge>
        )}
        {mediaUrl && (
          <SubtitlePreview
            videoRef={mediaRef}
            source={mediaUrl}
            script={script}
          />
        )}
        {mediaUrl && typesetting && activeItem && (
          <TypesettingOverlay
            videoRef={mediaRef}
            script={script}
            item={activeItem}
            onCommit={commitActiveText}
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
