import { Alert } from "@mantine/core";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
import SubtitlesOctopus from "libass-wasm";
import engineUrl from "libass-wasm/dist/js/subtitles-octopus-worker.js?url";
import wasmUrl from "libass-wasm/dist/js/subtitles-octopus-worker.wasm?url";
import rendererNotices from "libass-wasm/dist/js/COPYRIGHT?raw";
import fontLicense from "@fontsource/noto-sans/LICENSE?raw";
import fallbackFontUrl from "@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff2?url";
import vietnameseFontUrl from "@fontsource/noto-sans/files/noto-sans-vietnamese-400-normal.woff2?url";
import interLatin400Url from "@fontsource/inter/files/inter-latin-400-normal.woff2?url";
import interLatin700Url from "@fontsource/inter/files/inter-latin-700-normal.woff2?url";
import interVietnamese400Url from "@fontsource/inter/files/inter-vietnamese-400-normal.woff2?url";
import interVietnamese700Url from "@fontsource/inter/files/inter-vietnamese-700-normal.woff2?url";
import livvicLatin400Url from "@fontsource/livvic/files/livvic-latin-400-normal.woff2?url";
import livvicLatin700Url from "@fontsource/livvic/files/livvic-latin-700-normal.woff2?url";
import livvicVietnamese400Url from "@fontsource/livvic/files/livvic-vietnamese-400-normal.woff2?url";
import livvicVietnamese700Url from "@fontsource/livvic/files/livvic-vietnamese-700-normal.woff2?url";
import { serializeAss } from "../../utils/ass/ass";
import type { AssScript } from "../../utils/ass/types";
import { getVideoViewport } from "../../utils/editor/media";

type SubtitlePreviewProps = {
  videoRef: RefObject<HTMLVideoElement | null>;
  source: string;
  script: AssScript;
  currentMs: number;
};

export const SubtitlePreview = ({
  videoRef,
  source,
  script,
  currentMs,
}: SubtitlePreviewProps) => {
  const renderer = useRef<SubtitlesOctopus | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const subtitles = useMemo(() => serializeAss(script), [script]);
  const latestSubtitles = useRef(subtitles);
  latestSubtitles.current = subtitles;
  const [error, setError] = useState<string | null>(null);

  useLayoutEffect(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    let active = true;
    let instance: SubtitlesOctopus | null = null;
    let workerUrl: string | null = null;
    let size = "";
    const syncTime = () => {
      if (instance?.worker) instance.setCurrentTime(video.currentTime);
    };
    const syncPlayback = () => {
      if (!instance?.worker) return;
      instance.setRate(video.playbackRate);
      instance.setIsPaused(
        video.paused || video.seeking || video.readyState < 3,
        video.currentTime,
      );
      syncTime();
    };
    const pause = () => {
      if (instance?.worker) instance.setIsPaused(true, video.currentTime);
    };
    const resize = () => {
      if (!instance?.worker) return;
      const picture = getVideoViewport(
        video.clientWidth,
        video.clientHeight,
        video.videoWidth,
        video.videoHeight,
      );
      canvas.style.display = picture ? "block" : "none";
      if (!picture) return;
      Object.assign(canvas.style, {
        left: `${video.offsetLeft + picture.left}px`,
        top: `${video.offsetTop + picture.top}px`,
        width: `${picture.width}px`,
        height: `${picture.height}px`,
      });
      const scale = Math.min(
        window.devicePixelRatio || 1,
        1080 / picture.height,
      );
      const width = Math.max(1, Math.round(picture.width * scale));
      const height = Math.max(1, Math.round(picture.height * scale));
      const nextSize = `${width}x${height}`;
      if (size === nextSize) return;
      size = nextSize;
      instance.resize(width, height);
      // Changing canvas size clears it; a new track forces libass to redraw even when paused.
      instance.setTrack(latestSubtitles.current);
      syncPlayback();
    };
    const reportError = (reason: unknown) => {
      if (!active) return;
      const message =
        reason instanceof Error
          ? reason.message
          : reason instanceof ErrorEvent
            ? reason.message
            : String(reason);
      setError(`Subtitle preview unavailable: ${message}`);
    };
    setError(null);
    try {
      if (typeof Worker === "undefined" || typeof WebAssembly === "undefined") {
        throw new Error(
          "This browser requires Web Workers and WebAssembly for ASS previews.",
        );
      }
      // The classic worker needs Emscripten's locateFile to resolve Vite's hashed WASM asset.
      const bootstrap = `/* ${rendererNotices.replace(/\*\//g, "* /")}\n${fontLicense.replace(/\*\//g, "* /")} */
self.Module = { locateFile: () => ${JSON.stringify(new URL(wasmUrl, window.location.href).href)} };
importScripts(${JSON.stringify(new URL(engineUrl, window.location.href).href)});`;
      workerUrl = URL.createObjectURL(
        new Blob([bootstrap], { type: "text/javascript" }),
      );
      instance = new SubtitlesOctopus({
        canvas,
        subContent: latestSubtitles.current,
        workerUrl,
        fallbackFont: new URL(fallbackFontUrl, window.location.href).href,
        fonts: [
          vietnameseFontUrl,
          interLatin400Url,
          interLatin700Url,
          interVietnamese400Url,
          interVietnamese700Url,
          livvicLatin400Url,
          livvicLatin700Url,
          livvicVietnamese400Url,
          livvicVietnamese700Url,
        ].map((url) => new URL(url, window.location.href).href),
        libassMemoryLimit: 64,
        libassGlyphLimit: 16,
        onError: reportError,
        onReady: () => {
          if (!active || !instance?.worker) return;
          instance.setTrack(latestSubtitles.current);
          resize();
          syncPlayback();
        },
      });
      renderer.current = instance;
      resize();
    } catch (reason) {
      reportError(reason);
    }
    const observer = new ResizeObserver(resize);
    observer.observe(video);
    const listeners = {
      loadedmetadata: resize,
      resize,
      timeupdate: syncTime,
      playing: syncPlayback,
      pause,
      waiting: pause,
      seeking: pause,
      seeked: syncPlayback,
      ratechange: syncPlayback,
      ended: pause,
    };
    for (const [event, listener] of Object.entries(listeners))
      video.addEventListener(event, listener);
    return () => {
      active = false;
      observer.disconnect();
      for (const [event, listener] of Object.entries(listeners))
        video.removeEventListener(event, listener);
      renderer.current = null;
      // The library disposes itself on worker failure.
      if (instance?.worker) instance.dispose();
      if (workerUrl) URL.revokeObjectURL(workerUrl);
    };
  }, [source, videoRef]);

  useEffect(() => {
    const instance = renderer.current;
    if (!instance?.worker) return;
    const canvas = canvasRef.current;
    // An empty new track may not produce a frame to erase the old track.
    canvas?.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
    instance.setTrack(subtitles);
    instance.setCurrentTime(videoRef.current?.currentTime ?? 0);
  }, [subtitles, videoRef]);

  useEffect(() => {
    const instance = renderer.current;
    const video = videoRef.current;
    if (instance?.worker && video?.paused)
      instance.setCurrentTime(video.currentTime);
  }, [currentMs, videoRef]);

  return (
    <>
      <canvas
        ref={canvasRef}
        className="subtitle-preview-canvas"
        aria-hidden="true"
      />
      {error && (
        <Alert color="red" role="alert" className="subtitle-preview-error">
          {error}
        </Alert>
      )}
    </>
  );
};
