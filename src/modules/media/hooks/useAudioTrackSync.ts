import { useEffect, type RefObject } from "react";

/** Drift, in seconds, above which the audio track is moved back onto the video clock. */
const MAX_DRIFT_SECONDS = 0.15;

/**
 * Keeps an attached audio track in step with the video, which stays the clock for picture and playhead.
 * The audio plays while the video plays, pauses while it waits for data, and is re-aligned after seeks.
 */
export const useAudioTrackSync = (
  videoRef: RefObject<HTMLVideoElement | null>,
  audioRef: RefObject<HTMLAudioElement | null>,
  active: boolean,
) => {
  useEffect(() => {
    const video = videoRef.current;
    const audio = audioRef.current;
    if (!active || !video || !audio) return;

    const align = () => {
      if (Math.abs(audio.currentTime - video.currentTime) > MAX_DRIFT_SECONDS) {
        audio.currentTime = video.currentTime;
      }
    };
    // Autoplay can reject; the video keeps playing and the user can press play again.
    const play = () => {
      if (!audio.paused) return;
      align();
      void audio.play().catch(() => {});
    };
    const pause = () => audio.pause();
    const syncRate = () => {
      audio.playbackRate = video.playbackRate;
    };

    const listeners: Array<[string, () => void]> = [
      ["play", play],
      ["playing", play],
      ["pause", pause],
      ["waiting", pause],
      ["seeked", align],
      ["timeupdate", align],
      ["ratechange", syncRate],
    ];
    // The audio element reports its own metadata once a new track loads.
    const audioListeners: Array<[string, () => void]> = [
      ["loadedmetadata", align],
    ];
    for (const [type, handler] of listeners) {
      video.addEventListener(type, handler);
    }
    for (const [type, handler] of audioListeners) {
      audio.addEventListener(type, handler);
    }
    // The track may attach while the video is already playing.
    if (!video.paused) play();
    else align();
    syncRate();
    return () => {
      for (const [type, handler] of listeners) {
        video.removeEventListener(type, handler);
      }
      for (const [type, handler] of audioListeners) {
        audio.removeEventListener(type, handler);
      }
    };
  }, [videoRef, audioRef, active]);
};
