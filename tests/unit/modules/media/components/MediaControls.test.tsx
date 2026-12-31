import { MantineProvider } from "@mantine/core";
import { fireEvent, render, screen } from "@testing-library/react";
import { createStore, Provider } from "jotai";
import type { RefObject } from "react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MediaControls } from "@/modules/media/components/MediaControls";
import { theme } from "@/config/theme";
import { setPlayheadMs } from "@/modules/timeline/state/playhead";
import {
  defaultMutedAtom,
  defaultVolumeAtom,
  playheadSelectionAtom,
} from "@/modules/settings/state/preferences";
import { formatAssTimeMs } from "@/modules/ass/utils/ass";

const renderControls = (
  overrides: Partial<Parameters<typeof MediaControls>[0]> & {
    store?: ReturnType<typeof createStore>;
  } = {},
) => {
  const { store = createStore(), ...propOverrides } = overrides;
  const video = document.createElement("video");
  const videoRef: RefObject<HTMLVideoElement | null> = { current: video };
  const audio = document.createElement("audio");
  const audioRef: RefObject<HTMLAudioElement | null> = { current: audio };
  const props = {
    videoRef,
    audioRef,
    audioSource: null,
    source: "blob:media",
    durationMs: 10000,
    canPlayCurrent: true,
    canPlayNext: true,
    canPlaySelection: true,
    onSeek: vi.fn(),
    onTogglePlay: vi.fn(),
    onStepFrame: vi.fn(),
    onPlayCurrent: vi.fn(),
    onPlayNext: vi.fn(),
    onPlaySelection: vi.fn(),
    onPlaySelectionToEnd: vi.fn(),
    onInsertHere: vi.fn(),
    ...propOverrides,
  };
  render(
    <Provider store={store}>
      <MantineProvider theme={theme}>
        <MediaControls {...props} />
      </MantineProvider>
    </Provider>,
  );
  return { ...props, video, audio, store };
};

// Mantine Slider puts its label on the thumb only via a prop this component does not set,
// so the sliders are found through the wrapper classes the component provides.
const seekThumb = () =>
  document.querySelector<HTMLElement>(".media-controls-seek [role='slider']")!;
const volumeThumb = () =>
  document.querySelector<HTMLElement>(
    ".media-controls-volume [role='slider']",
  )!;

describe("MediaControls", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Mantine's Select scrolls the highlighted option into view, which jsdom does not implement.
    Element.prototype.scrollIntoView = vi.fn();
    setPlayheadMs(1500);
  });

  afterEach(() => {
    setPlayheadMs(0);
  });

  it("starts with the default volume and mute state from settings", () => {
    const store = createStore();
    store.set(defaultVolumeAtom, 40);
    store.set(defaultMutedAtom, true);
    const { video } = renderControls({ store });

    expect(video.volume).toBe(0.4);
    expect(video.muted).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Unmute" }));

    expect(video.muted).toBe(false);
    expect(store.get(defaultMutedAtom)).toBe(true);
  });

  it("shows the playhead and total duration as timecodes", () => {
    renderControls();

    expect(
      screen.getByText(`${formatAssTimeMs(1500)} / ${formatAssTimeMs(10000)}`),
    ).toBeTruthy();
  });

  it("calls the frame-step and toggle handlers from the transport buttons", () => {
    const { onStepFrame, onTogglePlay } = renderControls();

    fireEvent.click(screen.getByRole("button", { name: "Previous frame" }));
    fireEvent.click(screen.getByRole("button", { name: "Next frame" }));
    fireEvent.click(screen.getByRole("button", { name: "Play" }));

    expect(onStepFrame).toHaveBeenNthCalledWith(1, -1);
    expect(onStepFrame).toHaveBeenNthCalledWith(2, 1);
    expect(onTogglePlay).toHaveBeenCalledTimes(1);
  });

  it("switches the play button label when the video starts and pauses", () => {
    const { video } = renderControls();

    act(() => {
      fireEvent(video, new Event("play"));
    });
    expect(screen.getByRole("button", { name: "Pause" })).toBeTruthy();

    act(() => {
      fireEvent(video, new Event("pause"));
    });
    expect(screen.getByRole("button", { name: "Play" })).toBeTruthy();
  });

  it("toggles follow-playhead selection and shows its state", () => {
    const store = createStore();
    renderControls({ store });

    const toggle = screen.getByRole("button", { name: "Follow playhead" });
    expect(toggle.getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(toggle);
    expect(store.get(playheadSelectionAtom)).toBe("follow");
    expect(toggle.getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(toggle);
    expect(store.get(playheadSelectionAtom)).toBe("preserve");
  });

  it("mutes the video and toggles the mute button label", () => {
    const { video } = renderControls();

    fireEvent.click(screen.getByRole("button", { name: "Mute" }));

    expect(video.muted).toBe(true);
    expect(screen.getByRole("button", { name: "Unmute" })).toBeTruthy();
  });

  it("keeps the video silent and drives the attached audio track instead", () => {
    const { video, audio } = renderControls({ audioSource: "blob:track" });

    expect(video.muted).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Mute" }));
    expect(audio.muted).toBe(true);
    expect(video.muted).toBe(true);
  });

  it("applies the chosen playback speed to the video", async () => {
    const { video } = renderControls();

    fireEvent.click(screen.getByDisplayValue("1x"));
    fireEvent.click(await screen.findByRole("option", { name: "1.5x" }));

    expect(video.playbackRate).toBe(1.5);
  });

  it("seeks when the seek slider is released", () => {
    const { onSeek } = renderControls();

    fireEvent.keyDown(seekThumb(), { key: "ArrowRight" });

    expect(onSeek).toHaveBeenCalledWith(1500 + 1);
  });

  it("disables the seek slider when there is no media", () => {
    const { onSeek } = renderControls({ durationMs: 0 });

    expect(seekThumb().getAttribute("aria-disabled")).toBe("true");
    fireEvent.keyDown(seekThumb(), { key: "ArrowRight" });
    expect(onSeek).not.toHaveBeenCalled();
  });

  it("lowers the volume with the volume slider", () => {
    const { video } = renderControls();

    fireEvent.keyDown(volumeThumb(), { key: "ArrowLeft" });

    expect(video.volume).toBeCloseTo(0.95);
    expect(video.muted).toBe(false);
  });

  it("unmutes when the volume slider is moved while muted", () => {
    const { video } = renderControls();

    fireEvent.click(screen.getByRole("button", { name: "Mute" }));
    expect(video.muted).toBe(true);
    fireEvent.keyDown(volumeThumb(), { key: "ArrowRight" });

    expect(video.muted).toBe(false);
    expect(screen.getByRole("button", { name: "Mute" })).toBeTruthy();
  });

  it("enables the action buttons according to their props and forwards clicks", () => {
    const { onPlayCurrent, onPlayNext, onInsertHere } = renderControls({
      canPlayNext: false,
    });

    expect(
      (screen.getByRole("button", { name: "Play Next" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Play Current" }));
    fireEvent.click(screen.getByRole("button", { name: "Insert Here" }));

    expect(onPlayCurrent).toHaveBeenCalledTimes(1);
    expect(onInsertHere).toHaveBeenCalledTimes(1);
    expect(onPlayNext).not.toHaveBeenCalled();
  });

  it("forwards clicks from the play selected lines buttons", () => {
    const { onPlaySelection, onPlaySelectionToEnd } = renderControls();
    fireEvent.click(
      screen.getByRole("button", { name: "Play selected lines" }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Play selected lines to end" }),
    );
    expect(onPlaySelection).toHaveBeenCalledTimes(1);
    expect(onPlaySelectionToEnd).toHaveBeenCalledTimes(1);
  });
});
