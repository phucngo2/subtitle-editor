import { renderHook } from "@testing-library/react";
import type { RefObject } from "react";
import { describe, expect, it, vi } from "vitest";
import { useAudioTrackSync } from "@/modules/media/hooks/useAudioTrackSync";

/** A media element whose clock can be set directly; jsdom does not implement playback. */
const fakeMedia = <T extends HTMLMediaElement>(tag: "video" | "audio") => {
  const el = document.createElement(tag) as T;
  let time = 0;
  Object.defineProperty(el, "currentTime", {
    configurable: true,
    get: () => time,
    set: (value: number) => {
      time = value;
    },
  });
  el.play = vi.fn(() => Promise.resolve());
  el.pause = vi.fn();
  return el;
};

const setup = (active = true) => {
  const video = fakeMedia<HTMLVideoElement>("video");
  const audio = fakeMedia<HTMLAudioElement>("audio");
  const videoRef: RefObject<HTMLVideoElement | null> = { current: video };
  const audioRef: RefObject<HTMLAudioElement | null> = { current: audio };
  const hook = renderHook(
    ({ on }) => useAudioTrackSync(videoRef, audioRef, on),
    { initialProps: { on: active } },
  );
  return { video, audio, ...hook };
};

describe("useAudioTrackSync", () => {
  it("starts the track at the video's time when the video plays", () => {
    const { video, audio } = setup();
    video.currentTime = 12;

    video.dispatchEvent(new Event("play"));

    expect(audio.currentTime).toBe(12);
    expect(audio.play).toHaveBeenCalled();
  });

  it("pauses the track with the video and while the video is waiting for data", () => {
    const { video, audio } = setup();

    video.dispatchEvent(new Event("pause"));
    video.dispatchEvent(new Event("waiting"));

    expect(audio.pause).toHaveBeenCalledTimes(2);
  });

  it("re-aligns only when the drift is larger than the tolerance", () => {
    const { video, audio } = setup();
    audio.currentTime = 5;

    video.currentTime = 5.05;
    video.dispatchEvent(new Event("timeupdate"));
    expect(audio.currentTime).toBe(5);

    video.currentTime = 6;
    video.dispatchEvent(new Event("timeupdate"));
    expect(audio.currentTime).toBe(6);
  });

  it("does nothing while no track is attached", () => {
    const { video, audio } = setup(false);
    video.currentTime = 3;

    video.dispatchEvent(new Event("play"));

    expect(audio.play).not.toHaveBeenCalled();
    expect(audio.currentTime).toBe(0);
  });
});
