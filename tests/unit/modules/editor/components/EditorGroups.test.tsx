import { MantineProvider } from "@mantine/core";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { createStore, Provider } from "jotai";
import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { theme } from "@/config/theme";
import { scriptAtom, undoAtom } from "@/modules/ass/state/script";
import { typesettingModeAtom } from "@/modules/typesetting/state/typesetting";
import { MediaPlayerGroup } from "@/modules/media/components/MediaPlayerGroup";
import { SubtitleListGroup } from "@/modules/editor/components/SubtitleListGroup";
import { TextEditorGroup } from "@/modules/editor/components/TextEditorGroup";
import { TimelineGroup } from "@/modules/timeline/components/TimelineGroup";
import type { MediaPlayback } from "@/modules/media/hooks/useMediaPlayback";
import type { SubtitleEditing } from "@/modules/editor/hooks/useSubtitleEditing";
import type { KaraokeTap } from "@/modules/karaoke/hooks/useKaraokeTap";
import type { Timeline } from "@/modules/timeline/hooks/useTimeline";
import { createSubtitleItem, createEmptyScript } from "@/modules/ass/utils/ass";
import { pendingAudioFileAtom } from "@/modules/media/state/media";
import {
  audioSourceAtom,
  resolutionMismatchAtom,
  seekSelectedLineAtom,
} from "@/modules/settings/state/preferences";
import { MEDIA_ACCEPT } from "@/modules/ass/utils/pickFile";

// Child components are replaced with stubs that record their props, so each test checks what a group forwards.
const probes = vi.hoisted(() => ({
  controls: vi.fn(),
  preview: vi.fn(),
  waveform: vi.fn(),
  panel: vi.fn(),
  list: vi.fn(),
}));
const pickFileMock = vi.hoisted(() => vi.fn());

vi.mock("@/modules/media/components/MediaControls", () => ({
  MediaControls: (props: unknown) => {
    probes.controls(props);
    return <div>Controls stub</div>;
  },
}));
vi.mock("@/modules/typesetting/components/SubtitlePreview", () => ({
  SubtitlePreview: (props: unknown) => {
    probes.preview(props);
    return <div>Preview stub</div>;
  },
}));
vi.mock("@/modules/ass/utils/pickFile", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/ass/utils/pickFile")>()),
  pickFile: pickFileMock,
}));
vi.mock("@/modules/timeline/components/Waveform", () => ({
  Waveform: (props: unknown) => {
    probes.waveform(props);
    return <div>Waveform stub</div>;
  },
}));
vi.mock("@/modules/subtitles/components/SubtitlePanel", () => ({
  SubtitlePanel: (props: unknown) => {
    probes.panel(props);
    return <div>Panel stub</div>;
  },
}));
vi.mock("@/modules/subtitles/components/SubtitleList", () => ({
  SubtitleList: (props: unknown) => {
    probes.list(props);
    return <div>List stub</div>;
  },
}));

const makeMedia = (overrides: Partial<MediaPlayback> = {}) =>
  ({
    mediaRef: { current: null },
    mediaUrl: null,
    mediaDurationMs: 0,
    peaks: null,
    togglePlayback: vi.fn(),
    handleLoadedMetadata: vi.fn(),
    handleTimeUpdate: vi.fn(),
    seek: vi.fn(),
    stepFrameBy: vi.fn(),
    ...overrides,
  }) as unknown as MediaPlayback;

const makeEditing = (overrides: Partial<SubtitleEditing> = {}) =>
  ({
    events: [],
    selectedIds: [],
    selectedSet: new Set<string>(),
    activeItem: null,
    canPlayNext: false,
    selectedStyle: null,
    reveal: null,
    addSubtitle: vi.fn(),
    playCurrent: vi.fn(),
    playNext: vi.fn(),
    drawSubtitle: vi.fn(),
    selectSubtitle: vi.fn(),
    patchSubtitle: vi.fn(),
    patchActive: vi.fn(),
    setSelectedIds: vi.fn(),
    moveSubtitle: vi.fn(),
    setStyleForSelection: vi.fn(),
    ...overrides,
  }) as unknown as SubtitleEditing;

const makeTimeline = (overrides: Partial<Timeline> = {}) =>
  ({
    waveWrapRef: { current: null },
    timelineMs: 9000,
    effectivePx: 100,
    zoomBy: vi.fn(),
    ...overrides,
  }) as unknown as Timeline;

const makeTap = () =>
  ({
    session: null,
    start: vi.fn(),
    mark: vi.fn(),
    undo: vi.fn(),
    apply: vi.fn(),
    cancel: vi.fn(),
    replay: vi.fn(),
  }) as unknown as KaraokeTap;

const withProviders = (ui: ReactElement, store = createStore()) => (
  <Provider store={store}>
    <MantineProvider theme={theme}>{ui}</MantineProvider>
  </Provider>
);

const lastProps = (mock: ReturnType<typeof vi.fn>) =>
  mock.mock.calls[mock.mock.calls.length - 1][0];

describe("editor layout groups", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("MediaPlayerGroup", () => {
    it("shows a placeholder and no controls until a media file is open", () => {
      render(
        withProviders(
          <MediaPlayerGroup media={makeMedia()} editing={makeEditing()} />,
        ),
      );

      expect(
        screen.getByText("Open a video or audio file to preview it here."),
      ).toBeTruthy();
      expect(screen.queryByText("Controls stub")).toBeNull();
      expect(probes.preview).not.toHaveBeenCalled();
    });

    it("seeks on selection changes, but not when the selected line is edited", () => {
      const store = createStore();
      store.set(seekSelectedLineAtom, true);
      const media = makeMedia({ mediaUrl: "blob:clip" });
      const first = createSubtitleItem({ id: "a", start: 1000, end: 1800 });
      const next = createSubtitleItem({ id: "b", start: 2000, end: 2800 });
      const ui = (item: typeof first) =>
        withProviders(
          <MediaPlayerGroup
            media={media}
            editing={makeEditing({ activeItem: item })}
          />,
          store,
        );
      const { rerender } = render(ui(first));
      expect(media.seek).toHaveBeenLastCalledWith(1000);
      rerender(ui({ ...first, start: 1500 }));
      expect(media.seek).toHaveBeenCalledTimes(1);
      rerender(ui(next));
      expect(media.seek).toHaveBeenLastCalledWith(2000);
      localStorage.removeItem("video.seekSelectedLine");
    });

    it("asks once before resampling, and keeps the script unchanged on rejection", async () => {
      const store = createStore();
      const original = createEmptyScript();
      original.info.PlayResX = "640";
      original.info.PlayResY = "480";
      store.set(scriptAtom, original);
      store.set(resolutionMismatchAtom, "ask");
      const media = makeMedia({
        mediaUrl: "blob:clip",
        mediaFile: new File(["x"], "clip.mp4"),
      });
      const { container } = render(
        withProviders(
          <MediaPlayerGroup media={media} editing={makeEditing()} />,
          store,
        ),
      );
      const video = container.querySelector("video")!;
      Object.defineProperties(video, {
        videoWidth: { value: 1280 },
        videoHeight: { value: 720 },
      });
      fireEvent.loadedMetadata(video);
      expect(await screen.findByText("Video resolution differs")).toBeTruthy();
      expect(store.get(scriptAtom)).toBe(original);
      fireEvent.click(screen.getByRole("button", { name: "Keep unchanged" }));
      await waitFor(() =>
        expect(screen.queryByText("Video resolution differs")).toBeNull(),
      );
      fireEvent.loadedMetadata(video);
      expect(screen.queryByText("Video resolution differs")).toBeNull();
      expect(store.get(scriptAtom)).toBe(original);
      localStorage.removeItem("video.resolutionMismatch");
    });

    it("resamples after confirmation as one undoable change", async () => {
      const store = createStore();
      const original = createEmptyScript();
      original.info.PlayResX = "640";
      original.info.PlayResY = "480";
      store.set(scriptAtom, original);
      store.set(resolutionMismatchAtom, "ask");
      const media = makeMedia({
        mediaUrl: "blob:clip",
        mediaFile: new File(["x"], "clip.mp4"),
      });
      const { container } = render(
        withProviders(
          <MediaPlayerGroup media={media} editing={makeEditing()} />,
          store,
        ),
      );
      const video = container.querySelector("video")!;
      Object.defineProperties(video, {
        videoWidth: { value: 1280 },
        videoHeight: { value: 720 },
      });
      fireEvent.loadedMetadata(video);
      fireEvent.click(await screen.findByRole("button", { name: "Resample" }));
      expect(store.get(scriptAtom).info).toMatchObject({
        PlayResX: "1280",
        PlayResY: "720",
      });
      act(() => store.set(undoAtom));
      expect(store.get(scriptAtom)).toBe(original);
      localStorage.removeItem("video.resolutionMismatch");
    });

    it("resamples automatically as one undoable change when explicitly configured", () => {
      const store = createStore();
      const original = createEmptyScript();
      original.info.PlayResX = "640";
      original.info.PlayResY = "480";
      store.set(scriptAtom, original);
      store.set(resolutionMismatchAtom, "resample");
      const media = makeMedia({
        mediaUrl: "blob:clip",
        mediaFile: new File(["x"], "clip.mp4"),
      });
      const { container } = render(
        withProviders(
          <MediaPlayerGroup media={media} editing={makeEditing()} />,
          store,
        ),
      );
      const video = container.querySelector("video")!;
      Object.defineProperties(video, {
        videoWidth: { value: 1280 },
        videoHeight: { value: 720 },
      });
      fireEvent.loadedMetadata(video);
      expect(store.get(scriptAtom).info).toMatchObject({
        PlayResX: "1280",
        PlayResY: "720",
      });
      act(() => store.set(undoAtom));
      expect(store.get(scriptAtom)).toBe(original);
      localStorage.removeItem("video.resolutionMismatch");
    });

    it("asks for an audio file for a new video when audio source is manual", async () => {
      const store = createStore();
      store.set(audioSourceAtom, "manual");
      const chosen = new File(["a"], "voice.mp3", { type: "audio/mpeg" });
      pickFileMock.mockResolvedValueOnce(chosen);
      const media = makeMedia({
        mediaUrl: "blob:clip",
        mediaFile: new File(["x"], "clip.mp4", { type: "video/mp4" }),
      });
      render(
        withProviders(
          <MediaPlayerGroup media={media} editing={makeEditing()} />,
          store,
        ),
      );
      fireEvent.click(
        await screen.findByRole("button", { name: "Choose audio file" }),
      );
      await waitFor(() => expect(store.get(pendingAudioFileAtom)).toBe(chosen));
      expect(pickFileMock).toHaveBeenCalledWith(MEDIA_ACCEPT);
      localStorage.removeItem("audio.source");
    });

    it("does not ask for an audio file in the default video mode", () => {
      const media = makeMedia({
        mediaUrl: "blob:clip",
        mediaFile: new File(["x"], "clip.mp4", { type: "video/mp4" }),
      });
      render(
        withProviders(
          <MediaPlayerGroup media={media} editing={makeEditing()} />,
        ),
      );
      expect(screen.queryByText("Load audio file")).toBeNull();
    });

    it("does not play or pause on video clicks while visual typesetting is on", () => {
      const media = makeMedia({
        mediaUrl: "blob:clip",
        mediaDurationMs: 5000,
      });
      const store = createStore();
      store.set(typesettingModeAtom, true);
      const { container } = render(
        withProviders(
          <MediaPlayerGroup media={media} editing={makeEditing()} />,
          store,
        ),
      );

      fireEvent.click(container.querySelector("video") as HTMLVideoElement);

      expect(media.togglePlayback).not.toHaveBeenCalled();
    });

    it("plays or pauses when the video is clicked and forwards the transport callbacks", () => {
      const media = makeMedia({
        mediaUrl: "blob:clip",
        mediaDurationMs: 5000,
      });
      const editing = makeEditing({ canPlayNext: true });
      const { container } = render(
        withProviders(<MediaPlayerGroup media={media} editing={editing} />),
      );

      const video = container.querySelector("video") as HTMLVideoElement;
      fireEvent.click(video);
      fireEvent.loadedMetadata(video);
      fireEvent.timeUpdate(video);

      expect(media.togglePlayback).toHaveBeenCalledOnce();
      expect(media.handleLoadedMetadata).toHaveBeenCalledWith(video);
      expect(media.handleTimeUpdate).toHaveBeenCalledWith(video);
      expect(lastProps(probes.controls)).toMatchObject({
        source: "blob:clip",
        durationMs: 5000,
        canPlayNext: true,
        onSeek: media.seek,
        onStepFrame: media.stepFrameBy,
        onPlayNext: editing.playNext,
        onInsertHere: editing.addSubtitle,
      });
    });
  });

  describe("TimelineGroup", () => {
    it("fits audio data using the analysis rates of the loaded media", () => {
      const media = makeMedia({
        mediaUrl: "blob:clip",
        mediaDurationMs: 1000,
        peaks: new Float32Array(100),
        spectrum: new Uint8Array(30 * 48),
        analysisRates: { peaksPerSecond: 50, spectrumColumnsPerSecond: 15 },
      });
      render(
        withProviders(
          <TimelineGroup
            media={media}
            editing={makeEditing()}
            timeline={makeTimeline()}
            tap={makeTap()}
          />,
        ),
      );
      const waveform = lastProps(probes.waveform);
      expect(waveform.peaks).toHaveLength(50);
      expect(waveform.spectrum).toHaveLength(15 * 48);
      expect(waveform.peaksPerSecond).toBe(50);
      expect(waveform.spectrumColumnsPerSecond).toBe(15);
    });

    it("passes the single selected subtitle as the draggable block", () => {
      const media = makeMedia({ mediaUrl: "blob:clip" });
      const editing = makeEditing({
        selectedIds: ["a"],
        selectedSet: new Set(["a"]),
      });
      render(
        withProviders(
          <TimelineGroup
            media={media}
            editing={editing}
            timeline={makeTimeline()}
            tap={makeTap()}
          />,
        ),
      );

      expect(lastProps(probes.waveform)).toMatchObject({
        hasMedia: true,
        durationMs: 9000,
        pxPerSecond: 100,
        draggableId: "a",
        onSeek: media.seek,
        onZoomBy: expect.any(Function),
      });
    });

    it("makes no block draggable when several subtitles are selected", () => {
      render(
        withProviders(
          <TimelineGroup
            media={makeMedia()}
            editing={makeEditing({ selectedIds: ["a", "b"] })}
            timeline={makeTimeline()}
            tap={makeTap()}
          />,
        ),
      );

      expect(lastProps(probes.waveform)).toMatchObject({
        hasMedia: false,
        draggableId: null,
      });
    });

    it("writes a dragged block's timing with its gesture key", () => {
      const editing = makeEditing();
      render(
        withProviders(
          <TimelineGroup
            media={makeMedia()}
            editing={editing}
            timeline={makeTimeline()}
            tap={makeTap()}
          />,
        ),
      );

      lastProps(probes.waveform).onTimingChange("a", 100, 900, "timing:1");

      expect(editing.patchSubtitle).toHaveBeenCalledWith(
        "a",
        { start: 100, end: 900 },
        "timing:1",
      );
    });
  });

  describe("TextEditorGroup", () => {
    it("lists the script's style names and forwards the active subtitle", () => {
      const store = createStore();
      const script = createEmptyScript();
      store.set(scriptAtom, script);
      const editing = makeEditing({
        selectedStyle: "Default",
      });
      render(withProviders(<TextEditorGroup editing={editing} />, store));

      expect(lastProps(probes.panel)).toMatchObject({
        item: null,
        styleNames: script.styles.map((style) => style.Name),
        selectedStyle: "Default",
        onStyleChange: editing.setStyleForSelection,
        onChange: editing.patchActive,
      });
    });
  });

  describe("SubtitleListGroup", () => {
    it("forwards selection, reorder and reveal to the subtitle list", () => {
      const editing = makeEditing({
        reveal: { id: "b", nonce: 1 },
      } as Partial<SubtitleEditing>);
      render(withProviders(<SubtitleListGroup editing={editing} />));

      expect(lastProps(probes.list)).toMatchObject({
        events: editing.events,
        selectedIds: editing.selectedSet,
        onSelectionChange: editing.setSelectedIds,
        onMove: editing.moveSubtitle,
        revealRequest: editing.reveal,
      });
    });
  });
});
