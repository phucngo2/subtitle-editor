import { notifications } from "@mantine/notifications";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { useEffect, useRef, useState } from "react";
import { frameRateAtom } from "@/modules/timeline/state/frameRate";
import { waveformAtom } from "@/modules/media/state/waveform";
import {
  audioTrackFileAtom,
  dummyVideoAtom,
  loadedMediaFileAtom,
  mediaCloseRequestAtom,
  pendingAudioFileAtom,
  pendingMediaFileAtom,
  videoResolutionAtom,
  videoZoomAtom,
} from "@/modules/media/state/media";
import { useAudioTrackSync } from "@/modules/media/hooks/useAudioTrackSync";
import {
  defaultVideoZoomAtom,
  keepAudioTrackAtom,
  loopSelectionAtom,
  preRollMsAtom,
  spectrumQualityAtom,
  waveformDensityAtom,
} from "@/modules/settings/state/preferences";
import { PEAKS_PER_SECOND } from "@/modules/timeline/utils/timeline";
import { SPECTRUM_COLUMNS_PER_SECOND } from "@/modules/timeline/utils/spectrum";
import { mediaRequestAtom } from "@/state/ui";
import {
  getPlayheadMs,
  setPlayheadMs,
} from "@/modules/timeline/state/playhead";
import type { SubtitleItem } from "@/modules/ass/utils/types";
import { decodeWaveform } from "@/modules/media/utils/media";
import { stepFrame, stepFrameInTimes } from "@/modules/timeline/utils/timeline";
import { frameTimesAtom } from "@/modules/media/state/frameTimes";

/** Media loading, transport and playhead state for the Media Player group. */
export const useMediaPlayback = () => {
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [dummyVideo, setDummyVideo] = useAtom(dummyVideoAtom);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioTrackFile, setAudioTrackFile] = useAtom(audioTrackFileAtom);
  const keepAudioTrack = useAtomValue(keepAudioTrackAtom);
  const [pendingAudio, setPendingAudio] = useAtom(pendingAudioFileAtom);
  const [closeRequest, setCloseRequest] = useAtom(mediaCloseRequestAtom);
  const audioRef = useRef<HTMLAudioElement>(null);
  const [mediaDurationMs, setMediaDurationMs] = useState(0);
  const [peaks, setPeaks] = useState<Float32Array | null>(null);
  const [spectrum, setSpectrum] = useState<Uint8Array | null>(null);
  const frameRate = useAtomValue(frameRateAtom);
  const preRollMs = useAtomValue(preRollMsAtom);
  const loopSelection = useAtomValue(loopSelectionAtom);
  const [frameTimes, setFrameTimes] = useAtom(frameTimesAtom);
  const setWaveform = useSetAtom(waveformAtom);
  const defaultZoom = useAtomValue(defaultVideoZoomAtom);
  const waveformDensity = useAtomValue(waveformDensityAtom);
  const spectrumQuality = useAtomValue(spectrumQualityAtom);
  const [analysisRates, setAnalysisRates] = useState({
    peaksPerSecond: PEAKS_PER_SECOND,
    spectrumColumnsPerSecond: SPECTRUM_COLUMNS_PER_SECOND,
  });
  const setVideoZoom = useSetAtom(videoZoomAtom);
  const setVideoResolution = useSetAtom(videoResolutionAtom);
  const [pendingMedia, setPendingMedia] = useAtom(pendingMediaFileAtom);
  const setLoadedMediaFile = useSetAtom(loadedMediaFileAtom);
  const [mediaRequest, setMediaRequest] = useAtom(mediaRequestAtom);
  const mediaRef = useRef<HTMLVideoElement>(null);
  /** Set by "Play Current" / "Play Next"; playback pauses once the video reaches this time. */
  const playUntilMs = useRef<number | null>(null);
  /** Where a looping playback jumps back to, or null when not looping. */
  const loopStartMs = useRef<number | null>(null);
  // The last paused position we asked for. The video reports the time of the decoded frame it shows,
  // which can differ from the requested time, so stepping from it would repeat the same frame.
  const frameCursorMs = useRef<number | null>(null);
  const loadId = useRef(0);

  // Release the previous object URL when a new media file is loaded or the screen unmounts.
  useEffect(() => {
    if (!mediaUrl) return;
    return () => URL.revokeObjectURL(mediaUrl);
  }, [mediaUrl]);

  // The attached audio track plays through its own element, so it gets its own object URL.
  useEffect(() => {
    if (!audioTrackFile) {
      setAudioUrl(null);
      return;
    }
    const url = URL.createObjectURL(audioTrackFile);
    setAudioUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [audioTrackFile]);

  useAudioTrackSync(mediaRef, audioRef, audioUrl !== null);

  /** Clears the waveform and decodes `file` into it. A null file only clears. Older decodes are dropped. */
  const showWaveformOf = async (file: File | null) => {
    const id = ++loadId.current;
    const rates = {
      peaksPerSecond: waveformDensity,
      spectrumColumnsPerSecond: spectrumQuality,
    };
    setAnalysisRates(rates);
    setPeaks(null);
    setWaveform(null);
    setSpectrum(null);
    if (!file) {
      notifications.hide("waveform");
      return;
    }
    notifications.show({
      id: "waveform",
      message: "Decoding waveform…",
      loading: true,
      autoClose: false,
    });
    try {
      const decoded = await decodeWaveform(file, rates);
      if (id !== loadId.current) return;
      setPeaks(decoded.peaks);
      setWaveform({
        peaks: decoded.peaks,
        peaksPerSecond: rates.peaksPerSecond,
      });
      setSpectrum(decoded.spectrum);
      notifications.hide("waveform");
    } catch {
      if (id !== loadId.current) return;
      notifications.update({
        id: "waveform",
        message:
          "Waveform unavailable for this file. Playback and editing still work.",
        loading: false,
        autoClose: true,
      });
    }
  };

  const openMedia = async (file: File | null) => {
    if (!file) return;
    setVideoZoom(defaultZoom);
    setVideoResolution(null);
    setMediaFile(file);
    setLoadedMediaFile(file);
    setMediaUrl(URL.createObjectURL(file));
    setMediaDurationMs(0);
    setFrameTimes([]);
    setPlayheadMs(0);
    // Unless the user keeps it, an attached audio track belongs to the old video and goes with it.
    if (!keepAudioTrack) setAudioTrackFile(null);
    // A dummy video's track is silence, so there is no waveform worth decoding.
    await showWaveformOf(dummyVideo?.file === file ? null : file);
  };

  /** Attaches an audio file to play alongside the video. Without a video, it opens as the media. */
  const openAudioTrack = async (file: File | null) => {
    if (!file) return;
    if (!mediaFile) {
      await openMedia(file);
      return;
    }
    setAudioTrackFile(file);
    // The attached track is the sound the listener hears, so its waveform wins even over a dummy video.
    await showWaveformOf(file);
  };

  /** Detaches the audio track and goes back to the video's own waveform. */
  const closeAudioTrack = () => {
    if (!audioTrackFile) return;
    setAudioTrackFile(null);
    void showWaveformOf(
      mediaFile && dummyVideo?.file !== mediaFile ? mediaFile : null,
    );
  };

  /** Closes the video. An attached audio track takes its place as the media, so it is not lost. */
  const closeVideo = () => {
    if (audioTrackFile) {
      // The track becomes the media, so it must not also stay attached as a separate track.
      setAudioTrackFile(null);
      void openMedia(audioTrackFile);
      return;
    }
    loadId.current++;
    playUntilMs.current = null;
    loopStartMs.current = null;
    frameCursorMs.current = null;
    setMediaFile(null);
    setLoadedMediaFile(null);
    setMediaUrl(null);
    setDummyVideo(null);
    setVideoResolution(null);
    setMediaDurationMs(0);
    setFrameTimes([]);
    setPlayheadMs(0);
    setPeaks(null);
    setWaveform(null);
    setSpectrum(null);
    notifications.hide("waveform");
  };

  const seek = (ms: number) => {
    const video = mediaRef.current;
    if (video && mediaUrl) video.currentTime = ms / 1000;
    playUntilMs.current = null;
    loopStartMs.current = null;
    frameCursorMs.current = ms;
    setPlayheadMs(ms);
  };

  const togglePlayback = () => {
    const video = mediaRef.current;
    if (!video || !mediaUrl) return;
    playUntilMs.current = null;
    loopStartMs.current = null;
    if (video.paused) void video.play();
    else video.pause();
  };

  /** Seeks to a time and plays until the media ends or playback is paused. */
  const playFrom = (ms: number) => {
    const video = mediaRef.current;
    if (!video || !mediaUrl) return;
    seek(ms);
    void video.play();
  };

  /** Seeks to a subtitle, plays it, and pauses when its end time is reached. Pre-roll starts playback earlier, and loop repeats it. */
  const playSubtitle = (item: Pick<SubtitleItem, "start" | "end">) => {
    const video = mediaRef.current;
    if (!video || !mediaUrl) return;
    const startMs = Math.max(0, item.start - preRollMs);
    seek(startMs);
    playUntilMs.current = item.end;
    loopStartMs.current = startMs;
    void video.play();
  };

  /** The exact media time; the shared playhead only updates a few times per second. */
  const currentTimeMs = () => {
    const video = mediaRef.current;
    return video && mediaUrl ? video.currentTime * 1000 : getPlayheadMs();
  };

  /** Pauses playback and moves the cursor one frame forward or back, like Aegisub's Left/Right keys. */
  const stepFrameBy = (direction: 1 | -1) => {
    const video = mediaRef.current;
    const hasVideo = video !== null && mediaUrl !== null;
    const wasPlaying = hasVideo && !video.paused;
    if (hasVideo) video.pause();
    const cursor = frameCursorMs.current;
    const videoMs = hasVideo ? video.currentTime * 1000 : 0;
    // Trust the cursor only while the video still sits within a frame of it; otherwise it was moved elsewhere.
    const cursorIsCurrent =
      cursor !== null && Math.abs(videoMs - cursor) < 1000 / frameRate;
    const fromMs = !hasVideo
      ? getPlayheadMs()
      : !wasPlaying && cursorIsCurrent
        ? cursor
        : videoMs;
    // With real frame times, stay put at the first or last frame instead of inventing one on the grid.
    const next =
      frameTimes.length > 0
        ? (stepFrameInTimes(frameTimes, fromMs, direction) ?? fromMs)
        : stepFrame(fromMs, frameRate, direction);
    seek(
      hasVideo && mediaDurationMs > 0 ? Math.min(next, mediaDurationMs) : next,
    );
  };

  const handleLoadedMetadata = (video: HTMLVideoElement) => {
    const seconds = video.duration;
    if (Number.isFinite(seconds)) setMediaDurationMs(seconds * 1000);
  };

  const handleTimeUpdate = (video: HTMLVideoElement) => {
    const ms = video.currentTime * 1000;
    setPlayheadMs(ms);
    if (!video.paused) frameCursorMs.current = null;
    if (playUntilMs.current !== null && ms >= playUntilMs.current) {
      if (loopSelection && loopStartMs.current !== null) {
        // Jump back without seek(), which would also cancel the loop.
        video.currentTime = loopStartMs.current / 1000;
        return;
      }
      playUntilMs.current = null;
      video.pause();
    }
  };

  // Loads media picked in the File dialog.
  useEffect(() => {
    if (!pendingMedia) return;
    setPendingMedia(null);
    void openMedia(pendingMedia);
  }, [pendingMedia]);

  // Attaches an audio file picked in the File menu.
  useEffect(() => {
    if (!pendingAudio) return;
    setPendingAudio(null);
    void openAudioTrack(pendingAudio);
  }, [pendingAudio]);

  // Closes the video or the attached audio track when the File menu asks.
  useEffect(() => {
    if (!closeRequest) return;
    setCloseRequest(null);
    if (closeRequest === "audio") closeAudioTrack();
    else closeVideo();
  }, [closeRequest]);

  // Seeks and plays asked for by dialogs such as Go To and the translation assistant.
  useEffect(() => {
    if (!mediaRequest) return;
    setMediaRequest(null);
    if (mediaRequest.kind === "seek") seek(mediaRequest.ms);
    else playSubtitle(mediaRequest);
  }, [mediaRequest]);

  return {
    mediaRef,
    mediaUrl,
    mediaFile,
    audioRef,
    audioUrl,
    audioTrackFile,
    mediaDurationMs,
    peaks,
    spectrum,
    analysisRates,
    openMedia,
    openAudioTrack,
    closeAudioTrack,
    closeVideo,
    seek,
    togglePlayback,
    playSubtitle,
    playFrom,
    currentTimeMs,
    stepFrameBy,
    handleLoadedMetadata,
    handleTimeUpdate,
  };
};

export type MediaPlayback = ReturnType<typeof useMediaPlayback>;
