import { Alert } from "@mantine/core";
import { useAtomValue } from "jotai";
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
import {
  LIBASS_FALLBACK_FONT_URL,
  LIBASS_FONT_URLS,
} from "@/modules/styles/config/fonts";
import { serializeAss } from "@/modules/ass/utils/ass";
import type { AssScript } from "@/modules/ass/utils/types";
import { usePlayheadMs } from "@/modules/timeline/state/playhead";
import {
  getVideoViewport,
  videoDisplaySize,
} from "@/modules/media/utils/media";
import { previewHeightLimitAtom } from "@/modules/settings/state/preferences";

type SubtitlePreviewProps = {
  videoRef: RefObject<HTMLVideoElement | null>;
  source: string;
  script: AssScript;
};

export const SubtitlePreview = ({
  videoRef,
  source,
  script,
}: SubtitlePreviewProps) => {
  const currentMs = usePlayheadMs();
  const previewHeightLimit = useAtomValue(previewHeightLimitAtom);
  const renderer = useRef<SubtitlesOctopus | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const resizeRef = useRef<(() => void) | null>(null);
  const limitRef = useRef(previewHeightLimit);
  limitRef.current = previewHeightLimit;
  const subtitles = useMemo(() => serializeAss(script), [script]);
  const latestSubtitles = useRef(subtitles);
  latestSubtitles.current = subtitles;
  const [error, setError] = useState<string | null>(null);

  useLayoutEffect(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    // libass reads pixels back on the main thread; the context must request that before its first getContext call.
    canvas.getContext("2d", { willReadFrequently: true });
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
      const display = videoDisplaySize(video);
      const picture = getVideoViewport(
        video.clientWidth,
        video.clientHeight,
        display.width,
        display.height,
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
        limitRef.current / picture.height,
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
    resizeRef.current = resize;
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
        fallbackFont: new URL(LIBASS_FALLBACK_FONT_URL, window.location.href)
          .href,
        fonts: LIBASS_FONT_URLS.map(
          (url) => new URL(url, window.location.href).href,
        ),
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
    // The player positions the video with inline styles (zoom, aspect ratio, centring), which can
    // move it without resizing it, so style changes trigger a new measurement too.
    const styleObserver = new MutationObserver(resize);
    styleObserver.observe(video, {
      attributes: true,
      attributeFilter: ["style"],
    });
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
      styleObserver.disconnect();
      for (const [event, listener] of Object.entries(listeners))
        video.removeEventListener(event, listener);
      renderer.current = null;
      resizeRef.current = null;
      // The library disposes itself on worker failure.
      if (instance?.worker) instance.dispose();
      if (workerUrl) URL.revokeObjectURL(workerUrl);
    };
  }, [source, videoRef]);

  useEffect(() => {
    resizeRef.current?.();
  }, [previewHeightLimit]);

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
