import { MantineProvider } from "@mantine/core";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { getDefaultStore } from "jotai";
import { RESET } from "jotai/utils";
import type { RefObject } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SubtitlePreview } from "@/modules/typesetting/components/SubtitlePreview";
import { theme } from "@/config/theme";
import {
  createEmptyScript,
  createSubtitleItem,
  serializeAss,
} from "@/modules/ass/utils/ass";
import type { AssScript } from "@/modules/ass/utils/types";
import { previewHeightLimitAtom } from "@/modules/settings/state/preferences";

const libass = vi.hoisted(() => {
  type Options = {
    onError: (reason: unknown) => void;
    onReady: () => void;
  };
  class FakeOctopus {
    static instances: FakeOctopus[] = [];
    worker: object | undefined = {};
    options: Options;
    setTrack = vi.fn();
    setCurrentTime = vi.fn();
    setRate = vi.fn();
    setIsPaused = vi.fn();
    resize = vi.fn();
    dispose = vi.fn();
    constructor(options: Options) {
      this.options = options;
      FakeOctopus.instances.push(this);
    }
  }
  return { FakeOctopus };
});

vi.mock("libass-wasm", () => ({ default: libass.FakeOctopus }));

const renderPreview = (script: AssScript = createEmptyScript()) => {
  const video = document.createElement("video");
  const videoRef: RefObject<HTMLVideoElement | null> = { current: video };
  const ui = (next: AssScript) => (
    <MantineProvider theme={theme}>
      <SubtitlePreview videoRef={videoRef} source="blob:video" script={next} />
    </MantineProvider>
  );
  const utils = render(ui(script));
  return {
    video,
    ...utils,
    rerenderWith: (next: AssScript) => utils.rerender(ui(next)),
  };
};

const lastInstance = () => {
  const instances = libass.FakeOctopus.instances;
  return instances[instances.length - 1]!;
};

const sizeVideo = (video: HTMLVideoElement) => {
  Object.defineProperties(video, {
    clientWidth: { value: 640, configurable: true },
    clientHeight: { value: 360, configurable: true },
    videoWidth: { value: 1280, configurable: true },
    videoHeight: { value: 720, configurable: true },
  });
};

describe("SubtitlePreview", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    libass.FakeOctopus.instances.length = 0;
    HTMLCanvasElement.prototype.getContext = vi.fn(
      () => ({ clearRect: vi.fn() }) as unknown as CanvasRenderingContext2D,
    ) as unknown as typeof HTMLCanvasElement.prototype.getContext;
    URL.createObjectURL = vi.fn(() => "blob:worker");
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    getDefaultStore().set(previewHeightLimitAtom, RESET);
  });

  it("reports that previews are unavailable when Web Workers are missing", () => {
    vi.stubGlobal("Worker", undefined);
    renderPreview();

    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("Subtitle preview unavailable");
    expect(alert.textContent).toContain("Web Workers and WebAssembly");
    expect(libass.FakeOctopus.instances).toHaveLength(0);
  });

  it("starts the renderer with the serialized script once the worker is ready", () => {
    vi.stubGlobal("Worker", class {});
    const script = createEmptyScript();
    script.events.push(
      createSubtitleItem({ id: "a", start: 0, end: 1000, text: "Hello" }),
    );
    const { video } = renderPreview(script);
    sizeVideo(video);

    expect(libass.FakeOctopus.instances).toHaveLength(1);
    const instance = lastInstance();
    expect(instance.options).toMatchObject({
      subContent: serializeAss(script),
    });
    expect(screen.queryByRole("alert")).toBeNull();

    act(() => instance.options.onReady());
    expect(instance.setTrack).toHaveBeenCalledWith(serializeAss(script));
    expect(instance.resize).toHaveBeenCalledWith(640, 360);
  });

  it("resizes an existing renderer when the preview limit changes", () => {
    vi.stubGlobal("Worker", class {});
    const { video } = renderPreview();
    sizeVideo(video);
    const instance = lastInstance();
    act(() => instance.options.onReady());
    act(() => getDefaultStore().set(previewHeightLimitAtom, 180));
    expect(instance.resize).toHaveBeenLastCalledWith(320, 180);
    expect(libass.FakeOctopus.instances).toHaveLength(1);
  });

  it("forwards playback events from the video to the renderer", () => {
    vi.stubGlobal("Worker", class {});
    const { video } = renderPreview();
    sizeVideo(video);
    const instance = lastInstance();
    act(() => instance.options.onReady());

    Object.defineProperty(video, "currentTime", {
      value: 4.5,
      configurable: true,
    });
    fireEvent(video, new Event("timeupdate"));
    expect(instance.setCurrentTime).toHaveBeenLastCalledWith(4.5);

    fireEvent(video, new Event("pause"));
    expect(instance.setIsPaused).toHaveBeenLastCalledWith(true, 4.5);
  });

  it("pushes a changed script to the renderer as a new track", () => {
    vi.stubGlobal("Worker", class {});
    const { video, rerenderWith } = renderPreview();
    sizeVideo(video);
    const instance = lastInstance();
    act(() => instance.options.onReady());
    instance.setTrack.mockClear();

    const next = createEmptyScript();
    next.events.push(
      createSubtitleItem({ id: "b", start: 0, end: 1000, text: "Changed" }),
    );
    rerenderWith(next);

    expect(instance.setTrack).toHaveBeenCalledWith(serializeAss(next));
  });

  it("shows renderer errors and disposes the worker on unmount", () => {
    vi.stubGlobal("Worker", class {});
    const { video, unmount } = renderPreview();
    sizeVideo(video);
    const instance = lastInstance();

    act(() => instance.options.onError(new Error("wasm crashed")));
    expect(screen.getByRole("alert").textContent).toBe(
      "Subtitle preview unavailable: wasm crashed",
    );

    unmount();
    expect(instance.dispose).toHaveBeenCalledTimes(1);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:worker");
  });
});
