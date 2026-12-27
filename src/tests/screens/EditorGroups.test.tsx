import { MantineProvider } from "@mantine/core";
import { fireEvent, render, screen } from "@testing-library/react";
import { createStore, Provider } from "jotai";
import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { theme } from "../../config/theme";
import { scriptAtom } from "../../state/script";
import { showKaraokeAtom } from "../../state/timelineDisplay";
import { MediaPlayerGroup } from "../../screens/editor/components/MediaPlayerGroup";
import { SubtitleListGroup } from "../../screens/editor/components/SubtitleListGroup";
import { TextEditorGroup } from "../../screens/editor/components/TextEditorGroup";
import { TimelineGroup } from "../../screens/editor/components/TimelineGroup";
import type { KaraokeTimingControls } from "../../screens/editor/hooks/useKaraokeTiming";
import type { MediaPlayback } from "../../screens/editor/hooks/useMediaPlayback";
import type { SubtitleEditing } from "../../screens/editor/hooks/useSubtitleEditing";
import type { Timeline } from "../../screens/editor/hooks/useTimeline";
import { createEmptyScript } from "../../utils/ass/ass";

// Child components are replaced with stubs that record their props, so each test checks what a group forwards.
const probes = vi.hoisted(() => ({
  controls: vi.fn(),
  preview: vi.fn(),
  waveform: vi.fn(),
  panel: vi.fn(),
  list: vi.fn(),
}));

vi.mock("../../components/editor/MediaControls", () => ({
  MediaControls: (props: unknown) => {
    probes.controls(props);
    return <div>Controls stub</div>;
  },
}));
vi.mock("../../components/editor/SubtitlePreview", () => ({
  SubtitlePreview: (props: unknown) => {
    probes.preview(props);
    return <div>Preview stub</div>;
  },
}));
vi.mock("../../components/editor/Waveform", () => ({
  Waveform: (props: unknown) => {
    probes.waveform(props);
    return <div>Waveform stub</div>;
  },
}));
vi.mock("../../components/editor/SubtitlePanel", () => ({
  SubtitlePanel: (props: unknown) => {
    probes.panel(props);
    return <div>Panel stub</div>;
  },
}));
vi.mock("../../components/editor/SubtitleList", () => ({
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

const makeKaraoke = (overrides: Partial<KaraokeTimingControls> = {}) =>
  ({
    timing: null,
    canStart: false,
    canMark: false,
    start: vi.fn(),
    mark: vi.fn(),
    undo: vi.fn(),
    splitAt: vi.fn(),
    joinAt: vi.fn(),
    apply: vi.fn(),
    cancel: vi.fn(),
    playFromStart: vi.fn(),
    ...overrides,
  }) as unknown as KaraokeTimingControls;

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
            karaoke={makeKaraoke()}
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
            karaoke={makeKaraoke()}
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
            karaoke={makeKaraoke()}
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

    it("hides the karaoke row by default", () => {
      render(
        withProviders(
          <TimelineGroup
            media={makeMedia()}
            editing={makeEditing()}
            timeline={makeTimeline()}
            karaoke={makeKaraoke()}
          />,
        ),
      );
      expect(screen.queryByRole("button", { name: "Karaoke" })).toBeNull();
    });

    it("enables the Karaoke button only when karaoke can start", () => {
      const store = createStore();
      store.set(showKaraokeAtom, true);
      const karaoke = makeKaraoke({ canStart: false });
      const { rerender } = render(
        withProviders(
          <TimelineGroup
            media={makeMedia()}
            editing={makeEditing()}
            timeline={makeTimeline()}
            karaoke={karaoke}
          />,
          store,
        ),
      );
      const button = screen.getByRole("button", { name: "Karaoke" });
      expect((button as HTMLButtonElement).disabled).toBe(true);

      rerender(
        withProviders(
          <TimelineGroup
            media={makeMedia()}
            editing={makeEditing()}
            timeline={makeTimeline()}
            karaoke={makeKaraoke({ canStart: true })}
          />,
          store,
        ),
      );
      expect(
        (screen.getByRole("button", { name: "Karaoke" }) as HTMLButtonElement)
          .disabled,
      ).toBe(false);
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
