import { Badge, Button, Group, Modal, Text } from "@mantine/core";
import { SubtitlePreview } from "@/modules/typesetting/components/SubtitlePreview";
import { MediaControls } from "./MediaControls";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
} from "react";
import {
  pickedColorAtom,
  pickingColorAtom,
} from "@/modules/typesetting/state/colorPicker";
import { dialogAtom } from "@/state/ui";
import {
  dummyVideoAtom,
  pendingAudioFileAtom,
  videoAspectAtom,
  videoResolutionAtom,
  videoZoomAtom,
} from "@/modules/media/state/media";
import { getVideoViewport } from "@/modules/media/utils/media";
import { scriptAtom } from "@/modules/ass/state/script";
import { typesettingModeAtom } from "@/modules/typesetting/state/typesetting";
import { sampleVideoColor } from "@/modules/typesetting/utils/eyedropper";
import { TypesettingOverlay } from "@/modules/typesetting/components/TypesettingOverlay";
import type { MediaPlayback } from "@/modules/media/hooks/useMediaPlayback";
import type { SubtitleEditing } from "@/modules/editor/hooks/useSubtitleEditing";
import {
  audioSourceAtom,
  playheadSelectionAtom,
  resolutionMismatchAtom,
  seekSelectedLineAtom,
} from "@/modules/settings/state/preferences";
import { MEDIA_ACCEPT, pickFile } from "@/modules/ass/utils/pickFile";
import { getPlayheadMs } from "@/modules/timeline/state/playhead";
import {
  readPlayRes,
  resampleScript,
  type Resolution,
} from "@/modules/tools/utils/resample";
import { notify } from "@/helpers/notify";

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
  const [videoResolution, setVideoResolution] = useAtom(videoResolutionAtom);
  const zoom = useAtomValue(videoZoomAtom);
  const aspect = useAtomValue(videoAspectAtom);
  const dummy = useAtomValue(dummyVideoAtom);
  const frameRef = useRef<HTMLDivElement>(null);
  const [frameSize, setFrameSize] = useState({ width: 0, height: 0 });
  const setScript = useSetAtom(scriptAtom);
  const typesetting = useAtomValue(typesettingModeAtom);
  const { mediaRef, mediaUrl, mediaDurationMs } = media;
  const activeItem = editing.activeItem;
  const seekSelectedLine = useAtomValue(seekSelectedLineAtom);
  const playheadSelection = useAtomValue(playheadSelectionAtom);
  const mismatchMode = useAtomValue(resolutionMismatchAtom);
  const audioSource = useAtomValue(audioSourceAtom);
  const setPendingAudio = useSetAtom(pendingAudioFileAtom);
  // Video awaiting a manual audio choice; the prompt is shown only while it is still the media.
  const [audioPromptFile, setAudioPromptFile] = useState<File | null>(null);
  const [pendingResample, setPendingResample] = useState<{
    file: File;
    source: Resolution;
    target: Resolution;
  } | null>(null);
  useEffect(() => {
    const file = media.mediaFile;
    if (
      audioSource !== "manual" ||
      !file ||
      file === dummy?.file ||
      file.type.startsWith("audio/") ||
      media.audioTrackFile
    ) {
      return;
    }
    setAudioPromptFile(file);
    // Only a newly loaded video should prompt, so media.audioTrackFile is intentionally left out.
  }, [media.mediaFile, audioSource]);
  const handledMismatch = useRef<{ file: File; key: string } | null>(null);
  const selectionRef = useRef({ activeItem, seek: media.seek });
  selectionRef.current = { activeItem, seek: media.seek };

  useEffect(() => {
    const { activeItem: selected, seek } = selectionRef.current;
    if (!seekSelectedLine || !mediaUrl || !selected) return;
    // Follow mode selects the line the playhead is already in; seeking to its start would
    // rewind playback every time a new line is reached.
    const ms = getPlayheadMs();
    if (
      playheadSelection === "follow" &&
      ms >= selected.start &&
      ms < selected.end
    )
      return;
    seek(selected.start);
  }, [seekSelectedLine, mediaUrl, activeItem?.id]);

  useEffect(() => {
    setPendingResample(null);
  }, [media.mediaFile]);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const measure = () =>
      setFrameSize({ width: frame.clientWidth, height: frame.clientHeight });
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    measure();
    return () => observer.disconnect();
  }, []);

  // The picture's display size: a dummy video's size, the video's own size, or the script
  // resolution for audio-only media, so subtitles can still be previewed and typeset.
  const isDummy = dummy !== null && dummy.file === media.mediaFile;
  const handleResolution = (target: Resolution) => {
    const file = media.mediaFile;
    if (!file || isDummy || mismatchMode === "leave") return;
    const source = readPlayRes(script);
    if (source.x === target.x && source.y === target.y) return;
    const key = `${source.x}x${source.y}:${target.x}x${target.y}`;
    if (
      handledMismatch.current?.file === file &&
      handledMismatch.current.key === key
    )
      return;
    handledMismatch.current = { file, key };
    if (mismatchMode === "ask") {
      setPendingResample({ file, source, target });
      return;
    }
    setScript((current) =>
      resampleScript(current, {
        source: readPlayRes(current),
        target,
        mode: "stretch",
        manualOffsets: { left: 0, right: 0, top: 0, bottom: 0 },
      }),
    );
  };
  useEffect(() => {
    if (mismatchMode !== "ask") setPendingResample(null);
    if (videoResolution) handleResolution(videoResolution);
  }, [
    media.mediaFile,
    videoResolution?.x,
    videoResolution?.y,
    script.info.PlayResX,
    script.info.PlayResY,
    mismatchMode,
  ]);
  const acceptResample = () => {
    if (!pendingResample) return;
    const currentResolution = readPlayRes(script);
    if (
      pendingResample.file !== media.mediaFile ||
      currentResolution.x !== pendingResample.source.x ||
      currentResolution.y !== pendingResample.source.y
    ) {
      notify(
        "The video or script resolution changed; resampling was cancelled.",
      );
    } else {
      setScript((current) =>
        resampleScript(current, {
          source: pendingResample.source,
          target: pendingResample.target,
          mode: "stretch",
          manualOffsets: { left: 0, right: 0, top: 0, bottom: 0 },
        }),
      );
    }
    setPendingResample(null);
  };
  const source = isDummy
    ? { width: dummy.width, height: dummy.height }
    : videoResolution
      ? { width: videoResolution.x, height: videoResolution.y }
      : {
          width: Number(script.info.PlayResX) || 1920,
          height: Number(script.info.PlayResY) || 1080,
        };
  const display = aspect
    ? { width: source.height * aspect, height: source.height }
    : source;
  const fit = getVideoViewport(
    frameSize.width,
    frameSize.height,
    display.width,
    display.height,
  );
  // The video element is sized to the zoomed picture, so overlays that follow it line up.
  // Above 100% the frame scrolls.
  const videoStyle: CSSProperties | undefined = fit
    ? {
        inset: "auto",
        width: fit.width * zoom,
        height: fit.height * zoom,
        left: Math.max(0, (frameSize.width - fit.width * zoom) / 2),
        top: Math.max(0, (frameSize.height - fit.height * zoom) / 2),
        objectFit: "fill",
        // Tailwind's preflight caps media at the container width, which would squash a zoomed picture.
        maxWidth: "none",
        background: isDummy ? dummy.color : undefined,
        cursor: picking ? "crosshair" : undefined,
      }
    : picking
      ? { cursor: "crosshair" }
      : undefined;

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
      // Visual typesetting uses clicks on the video for its own handles, so it must not start playback.
      if (!typesetting) media.togglePlayback();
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
      <div
        ref={frameRef}
        className={["editor-media-frame", zoom > 1 ? "zoomed" : ""].join(" ")}
      >
        {mediaUrl ? (
          <video
            ref={mediaRef}
            className="editor-media"
            src={mediaUrl}
            playsInline
            data-display-width={display.width}
            data-display-height={display.height}
            style={videoStyle}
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
              if (video.videoWidth > 0 && video.videoHeight > 0) {
                handleResolution({ x: video.videoWidth, y: video.videoHeight });
              }
            }}
            onTimeUpdate={(e) => media.handleTimeUpdate(e.currentTarget)}
          />
        ) : (
          <div className="editor-media-placeholder">
            Open a video or audio file to preview it here.
          </div>
        )}
        {/* A separately attached audio track; the video is muted while it plays. */}
        {media.audioUrl && (
          <audio ref={media.audioRef} src={media.audioUrl} preload="auto" />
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
        <Modal
          opened={
            audioPromptFile !== null &&
            audioPromptFile === media.mediaFile &&
            !media.audioTrackFile
          }
          onClose={() => setAudioPromptFile(null)}
          title="Load audio file"
          centered
        >
          <Text size="sm">
            Audio source is set to manual. Choose the audio file to use for this
            video, or use the video&apos;s own sound.
          </Text>
          <Group justify="flex-end" mt="md">
            <Button variant="default" onClick={() => setAudioPromptFile(null)}>
              Use video audio
            </Button>
            <Button
              onClick={() => {
                void pickFile(MEDIA_ACCEPT).then((file) => {
                  if (file) setPendingAudio(file);
                });
                setAudioPromptFile(null);
              }}
            >
              Choose audio file
            </Button>
          </Group>
        </Modal>
        <Modal
          opened={pendingResample !== null}
          onClose={() => setPendingResample(null)}
          title="Video resolution differs"
          centered
        >
          <Text size="sm">
            The script is {pendingResample?.source.x} ×{" "}
            {pendingResample?.source.y}, while the video is{" "}
            {pendingResample?.target.x} × {pendingResample?.target.y}. Resample
            the script to the video size? Some tags or drawings may need manual
            adjustment. This change can be undone.
          </Text>
          <Group justify="flex-end" mt="md">
            <Button variant="default" onClick={() => setPendingResample(null)}>
              Keep unchanged
            </Button>
            <Button onClick={acceptResample}>Resample</Button>
          </Group>
        </Modal>
        {mediaUrl && (
          <SubtitlePreview
            videoRef={mediaRef}
            source={mediaUrl}
            script={script}
          />
        )}
        {mediaUrl && typesetting && activeItem && (
          <TypesettingOverlay
            key={activeItem.id}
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
          audioRef={media.audioRef}
          audioSource={media.audioUrl}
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
