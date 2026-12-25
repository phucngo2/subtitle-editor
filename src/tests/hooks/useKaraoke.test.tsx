import { act, fireEvent, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useKaraoke } from "../../screens/editor/hooks/useKaraoke";
import type { SubtitleItem } from "../../utils/ass/types";

const item = {
  id: "a",
  start: 1000,
  end: 4000,
  text: "Hi there",
} as SubtitleItem;

const setup = () => {
  const video = { currentTime: 0, pause: vi.fn() };
  const media = {
    mediaRef: { current: video },
    mediaUrl: "blob:video",
    playSubtitle: vi.fn(),
  };
  const editing = { activeItem: item, patchActive: vi.fn() };
  const hook = renderHook(() =>
    useKaraoke({
      media: media as never,
      editing: editing as never,
    }),
  );
  return { video, media, editing, hook };
};

describe("useKaraoke", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("marks each syllable and writes \\k tags on commit", () => {
    const { video, media, editing, hook } = setup();

    act(() => hook.result.current.start());
    expect(media.playSubtitle).toHaveBeenCalledWith(item);

    video.currentTime = 1.5;
    act(() => hook.result.current.mark());
    video.currentTime = 2.0;
    act(() => hook.result.current.mark());
    act(() => hook.result.current.commit());

    expect(editing.patchActive).toHaveBeenCalledWith({
      text: "{\\k50}Hi {\\k50}there",
    });
    expect(hook.result.current.session).toBeNull();
    expect(video.pause).toHaveBeenCalled();
  });

  it("does not apply until every syllable is marked", () => {
    const { video, editing, hook } = setup();
    act(() => hook.result.current.start());
    video.currentTime = 1.5;
    act(() => hook.result.current.mark());
    act(() => hook.result.current.commit());

    expect(editing.patchActive).not.toHaveBeenCalled();
    expect(hook.result.current.session?.marks).toHaveLength(1);
  });

  it("leaves Space alone when no session is running", () => {
    const { hook } = setup();
    const event = new KeyboardEvent("keydown", { key: " ", cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    expect(hook.result.current.session).toBeNull();
  });

  it("uses Space to mark while a session runs, without typing into text fields", () => {
    const { video, hook } = setup();
    act(() => hook.result.current.start());
    video.currentTime = 1.2;
    fireEvent.keyDown(window, { key: " " });
    expect(hook.result.current.session?.marks).toEqual([1200]);
  });
});
