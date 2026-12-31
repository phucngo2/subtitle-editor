import { act, renderHook } from "@testing-library/react";
import { createStore, Provider } from "jotai";
import { createElement, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSubtitleEditing } from "@/modules/editor/hooks/useSubtitleEditing";
import { setPlayheadMs } from "@/modules/timeline/state/playhead";
import { autoPlayOnCommitAtom } from "@/modules/timeline/state/timelineDisplay";
import { previewRange } from "@/modules/timeline/utils/timeline";
import { scriptAtom } from "@/modules/ass/state/script";
import { revealAtom, selectedIdsAtom } from "@/state/ui";
import { createEmptyScript, createSubtitleItem } from "@/modules/ass/utils/ass";
import type { SubtitleItem } from "@/modules/ass/utils/types";
import { notify } from "@/helpers/notify";
import { subtitlesToClipboard } from "@/modules/subtitles/utils/subtitles";
import {
  confirmDeleteAtom,
  followingDurationAtom,
  inheritStyleAtom,
  newSubtitleActorAtom,
  newSubtitleLayerAtom,
  newSubtitleStyleAtom,
  subtitleDurationAtom,
} from "@/modules/settings/state/preferences";

vi.mock("@/helpers/notify", () => ({ notify: vi.fn() }));

const item = (
  id: string,
  start: number,
  end: number,
  style = "Default",
  text = "",
) => createSubtitleItem({ id, start, end, style, text });

const a = item("a", 0, 1000, "Default", "Hello");
const b = item("b", 2000, 3000, "Default", "World");
const c = item("c", 4000, 6000, "Alt", "!");

let store: ReturnType<typeof createStore>;
const wrapper = ({ children }: { children: ReactNode }) =>
  createElement(Provider, { store }, children);

const events = () => store.get(scriptAtom).events;
const ids = () => events().map((event) => event.id);

const setup = (initial: SubtitleItem[], selected: string[] = []) => {
  store.set(scriptAtom, { ...createEmptyScript(), events: initial });
  store.set(selectedIdsAtom, selected);
  const playSubtitle = vi.fn();
  const playFrom = vi.fn();
  const hook = renderHook(
    () => useSubtitleEditing({ playSubtitle, playFrom }),
    {
      wrapper,
    },
  );
  return { ...hook, playSubtitle, playFrom };
};

const clipboard = {
  writeText: vi.fn<(text: string) => Promise<void>>(),
  readText: vi.fn<() => Promise<string>>(),
};

beforeEach(() => {
  store = createStore();
  vi.clearAllMocks();
  clipboard.writeText.mockResolvedValue(undefined);
  clipboard.readText.mockResolvedValue("");
  vi.spyOn(window, "confirm").mockReturnValue(true);
  Object.defineProperty(navigator, "clipboard", {
    value: clipboard,
    configurable: true,
  });
  setPlayheadMs(0);
});

describe("useSubtitleEditing selection", () => {
  it("replaces the selection, or toggles ids when additive", () => {
    const { result } = setup([a, b, c]);
    act(() => result.current.selectSubtitle("a", false));
    expect(store.get(selectedIdsAtom)).toEqual(["a"]);
    act(() => result.current.selectSubtitle("b", true));
    expect(store.get(selectedIdsAtom)).toEqual(["a", "b"]);
    act(() => result.current.selectSubtitle("a", true));
    expect(store.get(selectedIdsAtom)).toEqual(["b"]);
  });

  it("uses the last selected id as active and reports a style only when all selected styles match", () => {
    const { result } = setup([a, b, c], ["a", "b"]);
    expect(result.current.activeItem?.id).toBe("b");
    expect(result.current.selectedStyle).toBe("Default");

    act(() => result.current.selectSubtitle("c", true));
    expect(result.current.activeItem?.id).toBe("c");
    expect(result.current.selectedStyle).toBeNull();
  });

  it("drops selected ids that are removed from the script", () => {
    setup([a, b, c], ["a", "b"]);
    act(() =>
      store.set(scriptAtom, { ...store.get(scriptAtom), events: [b, c] }),
    );
    expect(store.get(selectedIdsAtom)).toEqual(["b"]);
  });

  it("steps the selection and clamps at both ends", () => {
    const { result } = setup([a, b, c], ["a"]);
    act(() => result.current.stepSelection(1));
    expect(store.get(selectedIdsAtom)).toEqual(["b"]);
    expect(store.get(revealAtom)).toEqual({ id: "b" });

    act(() => result.current.stepSelection(-5));
    expect(store.get(selectedIdsAtom)).toEqual(["a"]);
  });

  it("selects the first subtitle when stepping with nothing selected", () => {
    const { result } = setup([a, b, c]);
    act(() => result.current.stepSelection(1));
    expect(store.get(selectedIdsAtom)).toEqual(["a"]);
  });

  it("selects every subtitle", () => {
    const { result } = setup([a, b, c]);
    act(() => result.current.selectAll());
    expect(store.get(selectedIdsAtom)).toEqual(["a", "b", "c"]);
  });
});

describe("useSubtitleEditing playback", () => {
  it("plays the next subtitle and moves the selection to it", () => {
    const { result, playSubtitle } = setup([a, b, c], ["a"]);
    act(() => result.current.playNext());
    expect(store.get(selectedIdsAtom)).toEqual(["b"]);
    expect(playSubtitle).toHaveBeenCalledWith(b);
  });

  it("does not play past the last subtitle", () => {
    const { result, playSubtitle } = setup([a, b, c], ["c"]);
    expect(result.current.canPlayNext).toBe(false);
    act(() => result.current.playNext());
    expect(playSubtitle).not.toHaveBeenCalled();
  });

  it("plays the active subtitle", () => {
    const { result, playSubtitle } = setup([a, b, c], ["a"]);
    act(() => result.current.playCurrent());
    expect(playSubtitle).toHaveBeenCalledWith(a);
  });

  it("plays from the earliest selected start to the end of the media", () => {
    const { result, playFrom, playSubtitle } = setup([a, b, c], ["c", "b"]);
    act(() => result.current.playSelectionToEnd());
    expect(playFrom).toHaveBeenCalledWith(b.start);
    expect(playSubtitle).not.toHaveBeenCalled();
  });

  it("does nothing for play to end without a selection", () => {
    const { result, playFrom } = setup([a, b, c], []);
    act(() => result.current.playSelectionToEnd());
    expect(playFrom).not.toHaveBeenCalled();
  });
});

describe("useSubtitleEditing creating subtitles", () => {
  it("adds a subtitle after the active one, starting at the playhead", () => {
    setPlayheadMs(1234.4);
    const { result } = setup([a, b, c], ["a"]);
    act(() => result.current.addSubtitle());

    const [, added] = events();
    expect(events()).toHaveLength(4);
    expect(added.start).toBe(1234);
    expect(added.end).toBe(3234);
    expect(added.style).toBe("Default");
    expect(store.get(selectedIdsAtom)).toEqual([added.id]);
  });

  it("uses configured durations for new and following subtitles", () => {
    store.set(subtitleDurationAtom, 3500);
    store.set(followingDurationAtom, 7000);
    const { result } = setup([c], ["c"]);
    act(() => result.current.addSubtitle());
    expect(events()[1].end - events()[1].start).toBe(3500);
    act(() => result.current.insertFollowingSubtitle());
    expect(events()[2].end - events()[2].start).toBe(7000);
    localStorage.removeItem("timing.durationMs");
    localStorage.removeItem("timing.followingDurationMs");
  });

  it("draws a subtitle in start-time order", () => {
    const { result } = setup([a, b, c]);
    act(() => result.current.drawSubtitle(1500.6, 1900));
    expect(events()[1].start).toBe(1501);
    expect(events()[1].end).toBe(1900);
    expect(events()).toHaveLength(4);
  });

  it("inserts a subtitle that follows the active one", () => {
    const { result } = setup([a, b, c], ["a"]);
    act(() => result.current.insertFollowingSubtitle());
    expect(events()[1].start).toBe(1000);
    expect(events()[1].end).toBe(2000);
  });

  it("gives the last subtitle a fallback duration when inserting after it", () => {
    const { result } = setup([a, b, c], ["c"]);
    act(() => result.current.insertFollowingSubtitle());
    expect(events()[3].start).toBe(6000);
    expect(events()[3].end).toBe(11000);
  });

  it("does nothing to insert when no subtitle is active", () => {
    const { result } = setup([a, b, c]);
    act(() => result.current.insertFollowingSubtitle());
    expect(events()).toHaveLength(3);
  });

  it("duplicates the selection and selects the copies", () => {
    const { result } = setup([a, b, c], ["a", "b"]);
    act(() => result.current.duplicateSelection());
    const selected = store.get(selectedIdsAtom);
    expect(events()).toHaveLength(5);
    expect(selected).toHaveLength(2);
    expect(selected.some((id) => ["a", "b", "c"].includes(id))).toBe(false);
  });
});

describe("useSubtitleEditing editing", () => {
  it("patches the active subtitle only", () => {
    const { result } = setup([a, b, c]);
    act(() => result.current.patchActive({ text: "ignored" }));
    expect(events().map((e) => e.text)).toEqual(["Hello", "World", "!"]);

    act(() => result.current.selectSubtitle("b", false));
    act(() => result.current.patchActive({ text: "Updated" }));
    expect(events()[1].text).toBe("Updated");
  });

  it("patches a subtitle by id", () => {
    const { result } = setup([a, b, c]);
    act(() => result.current.patchSubtitle("c", { style: "Default" }));
    expect(events()[2].style).toBe("Default");
  });

  it("applies a style to the whole selection", () => {
    const { result } = setup([a, b, c], ["a", "b"]);
    act(() => result.current.setStyleForSelection("Alt"));
    expect(events().map((e) => e.style)).toEqual(["Alt", "Alt", "Alt"]);
  });

  it("moves a subtitle to a new position", () => {
    const { result } = setup([a, b, c]);
    act(() => result.current.moveSubtitle(0, 2));
    expect(ids()).toEqual(["b", "c", "a"]);
  });

  it("deletes the selection and clears it", async () => {
    const { result } = setup([a, b, c], ["a", "b"]);
    await act(() => result.current.deleteSelection());
    expect(ids()).toEqual(["c"]);
    expect(store.get(selectedIdsAtom)).toEqual([]);
  });

  it("keeps the selection when the delete confirmation is declined", async () => {
    vi.spyOn(window, "confirm").mockReturnValueOnce(false);
    const { result } = setup([a, b, c], ["a"]);
    await act(() => result.current.deleteSelection());
    expect(ids()).toEqual(["a", "b", "c"]);
  });

  it("deletes without asking when the confirm setting is off", async () => {
    const confirm = vi.spyOn(window, "confirm");
    confirm.mockClear();
    store.set(confirmDeleteAtom, false);
    const { result } = setup([a, b, c], ["a"]);
    await act(() => result.current.deleteSelection());
    expect(confirm).not.toHaveBeenCalled();
    expect(ids()).toEqual(["b", "c"]);
  });

  it("ignores delete when nothing is selected", async () => {
    const { result } = setup([a, b, c]);
    await act(() => result.current.deleteSelection());
    expect(ids()).toEqual(["a", "b", "c"]);
  });
});

describe("useSubtitleEditing clipboard", () => {
  it("returns false without touching the clipboard when nothing is selected", async () => {
    const { result } = setup([a, b, c]);
    let copied = true;
    await act(async () => {
      copied = await result.current.copySelection();
    });
    expect(copied).toBe(false);
    expect(clipboard.writeText).not.toHaveBeenCalled();
  });

  it("copies the selection as .ass text and reports the count", async () => {
    const { result } = setup([a, b, c], ["a", "b"]);
    await act(async () => {
      await result.current.copySelection();
    });
    const written = clipboard.writeText.mock.calls[0][0];
    expect(written).toContain("Hello");
    expect(written).toContain("World");
    expect(written).not.toContain("!");
    expect(notify).toHaveBeenCalledWith("Copied 2 subtitle(s)");
  });

  it("reports a clipboard write failure and keeps the subtitles on cut", async () => {
    clipboard.writeText.mockRejectedValue(new Error("denied"));
    const { result } = setup([a, b, c], ["a"]);
    await act(async () => {
      await result.current.cutSelection();
    });
    expect(notify).toHaveBeenCalledWith("Could not write to the clipboard.");
    expect(ids()).toEqual(["a", "b", "c"]);
  });

  it("removes the subtitles on cut after a successful copy", async () => {
    const { result } = setup([a, b, c], ["a"]);
    await act(async () => {
      await result.current.cutSelection();
    });
    expect(ids()).toEqual(["b", "c"]);
  });

  it("pastes copied subtitles after the active one and selects them", async () => {
    const { result } = setup([a, b, c], ["a", "b"]);
    await act(async () => {
      await result.current.copySelection();
    });
    act(() => result.current.selectSubtitle("c", false));
    clipboard.readText.mockImplementation(() =>
      Promise.resolve(clipboard.writeText.mock.calls[0][0]),
    );
    await act(async () => {
      await result.current.pasteFromClipboard();
    });

    expect(events().map((e) => e.text)).toEqual([
      "Hello",
      "World",
      "!",
      "Hello",
      "World",
    ]);
    const selected = store.get(selectedIdsAtom);
    expect(selected).toHaveLength(2);
    expect(selected).toEqual(ids().slice(3));
    expect(notify).toHaveBeenLastCalledWith("Pasted 2 subtitle(s)");
  });

  it("reports when the clipboard cannot be read", async () => {
    clipboard.readText.mockRejectedValue(new Error("denied"));
    const { result } = setup([a]);
    await act(async () => {
      await result.current.pasteFromClipboard();
    });
    expect(notify).toHaveBeenCalledWith("Could not read the clipboard.");
    expect(ids()).toEqual(["a"]);
  });

  it("pastes plain text such as lyrics as one line per text line", async () => {
    clipboard.readText.mockResolvedValue("first verse\n\nsecond verse\n");
    const { result } = setup([a], ["a"]);
    await act(async () => {
      await result.current.pasteFromClipboard();
    });
    expect(
      events().map((event) => [event.text, event.start, event.end]),
    ).toEqual([
      [a.text, a.start, a.end],
      ["first verse", 0, 0],
      ["second verse", 0, 0],
    ]);
  });

  it("reports an empty clipboard and leaves the script unchanged", async () => {
    clipboard.readText.mockResolvedValue("  \n ");
    const { result } = setup([a]);
    await act(async () => {
      await result.current.pasteFromClipboard();
    });
    expect(notify).toHaveBeenCalledWith("The clipboard is empty.");
    expect(ids()).toEqual(["a"]);
  });
});

describe("useSubtitleEditing new subtitle defaults", () => {
  afterEach(() => localStorage.clear());

  it("uses fixed style, actor and layer from settings for new subtitles", () => {
    store.set(newSubtitleStyleAtom, "Alt");
    store.set(newSubtitleActorAtom, "Narrator");
    store.set(newSubtitleLayerAtom, 3);
    const { result } = setup([a], ["a"]);
    const script = store.get(scriptAtom);
    act(() =>
      store.set(scriptAtom, {
        ...script,
        styles: [...script.styles, { ...script.styles[0], Name: "Alt" }],
      }),
    );
    act(() => result.current.addSubtitle());
    expect(events()[1]).toMatchObject({
      style: "Alt",
      name: "Narrator",
      layer: 3,
    });
  });

  it("falls back to the default style when the fixed style is missing", () => {
    store.set(newSubtitleStyleAtom, "Missing");
    const { result } = setup([a], ["a"]);
    act(() => result.current.addSubtitle());
    expect(events()[1].style).toBe("Default");
  });

  it("does not copy the active style when style inheritance is off", () => {
    store.set(inheritStyleAtom, false);
    const { result } = setup([c], ["c"]);
    act(() => result.current.insertFollowingSubtitle());
    expect(events()[1].style).toBe("Default");
  });
});

describe("useSubtitleEditing inserting and splitting", () => {
  it("inserts a subtitle before the given one and selects it", () => {
    const { result } = setup([a, b, c], ["b"]);
    act(() => result.current.insertPrecedingSubtitle());
    expect(events()).toHaveLength(4);
    expect(ids()[2]).toBe("b");
    expect(store.get(selectedIdsAtom)).toEqual([ids()[1]]);
  });

  it("returns the new id when inserting after a known subtitle", () => {
    const { result } = setup([a, b, c]);
    let newId: string | null = null;
    act(() => {
      newId = result.current.insertSubtitleAfter("a");
    });
    expect(newId).not.toBeNull();
    expect(ids()[1]).toBe(newId);
  });

  it("returns null when inserting after an unknown subtitle", () => {
    const { result } = setup([a, b, c]);
    let newId: string | null = "unset";
    act(() => {
      newId = result.current.insertSubtitleAfter("missing");
    });
    expect(newId).toBeNull();
    expect(events()).toHaveLength(3);
  });

  it("splits the active subtitle at the playhead", () => {
    setPlayheadMs(2500);
    const { result } = setup([a, b, c], ["b"]);
    act(() => result.current.splitAtPlayhead());
    expect(events()).toHaveLength(4);
    expect(store.get(selectedIdsAtom)).toHaveLength(2);
  });

  it("notifies instead of splitting when the playhead is at an edge", () => {
    setPlayheadMs(2000);
    const { result } = setup([a, b, c], ["b"]);
    act(() => result.current.splitAtPlayhead());
    expect(events()).toHaveLength(3);
    expect(notify).toHaveBeenCalledWith(
      "Move the playhead inside the subtitle to split it.",
    );
  });

  it("does nothing to split without an active subtitle", () => {
    const { result } = setup([a, b, c]);
    act(() => result.current.splitAtPlayhead());
    expect(events()).toHaveLength(3);
  });

  it("joins the selection into one subtitle", () => {
    const { result } = setup([a, b, c], ["a", "b"]);
    act(() => result.current.joinSelection());
    expect(events()).toHaveLength(2);
    expect(store.get(selectedIdsAtom)).toHaveLength(1);
  });

  it("notifies when joining fewer than two subtitles", () => {
    const { result } = setup([a, b, c], ["a"]);
    act(() => result.current.joinSelection());
    expect(events()).toHaveLength(3);
    expect(notify).toHaveBeenCalledWith(
      "Select two or more subtitles to join.",
    );
  });

  it("duplicates the selection backward", () => {
    const { result } = setup([a, b], ["a"]);
    act(() => result.current.duplicateSelectionBackward());
    expect(events()).toHaveLength(3);
  });

  it("plays from the next line when committing with autoplay on", () => {
    store.set(autoPlayOnCommitAtom, true);
    const { result, playSubtitle } = setup([a, b, c], ["a"]);
    act(() => result.current.commitAndNext());
    expect(store.get(selectedIdsAtom)).toEqual(["b"]);
    expect(playSubtitle).toHaveBeenCalledWith(b);
  });

  it("moves to the next line without playing when autoplay is off", () => {
    store.set(autoPlayOnCommitAtom, false);
    const { result, playSubtitle } = setup([a, b, c], ["a"]);
    act(() => result.current.commitAndNext());
    expect(store.get(selectedIdsAtom)).toEqual(["b"]);
    expect(playSubtitle).not.toHaveBeenCalled();
  });

  it("adds a following subtitle when committing on the last line", () => {
    const { result } = setup([a, b, c], ["c"]);
    act(() => result.current.commitAndNext());
    expect(events()).toHaveLength(4);
    expect(store.get(revealAtom)).toEqual({ id: ids()[3] });
  });

  it("does nothing to commit without an active subtitle", () => {
    const { result } = setup([a, b, c]);
    act(() => result.current.commitAndNext());
    expect(events()).toHaveLength(3);
  });
});

describe("useSubtitleEditing playback helpers", () => {
  it("does not play next without an active subtitle", () => {
    const { result, playSubtitle } = setup([a, b]);
    act(() => result.current.playNext());
    expect(playSubtitle).not.toHaveBeenCalled();
  });

  it("plays a preview window around the active subtitle edge", () => {
    const { result, playSubtitle } = setup([b], ["b"]);
    act(() => result.current.playPreview("first"));
    expect(playSubtitle).toHaveBeenCalledWith(previewRange(b, "first"));
  });

  it("does not play a preview without an active subtitle", () => {
    const { result, playSubtitle } = setup([b]);
    act(() => result.current.playPreview("last"));
    expect(playSubtitle).not.toHaveBeenCalled();
  });

  it("plays the span covering the whole selection", () => {
    const { result, playSubtitle } = setup([a, b, c], ["a", "c"]);
    act(() => result.current.playSelection());
    expect(playSubtitle).toHaveBeenCalledWith({ start: 0, end: 6000 });
  });

  it("does not play an empty selection", () => {
    const { result, playSubtitle } = setup([a, b, c]);
    act(() => result.current.playSelection());
    expect(playSubtitle).not.toHaveBeenCalled();
  });
});

describe("useSubtitleEditing selection editing", () => {
  it("steps the selection without moving when there are no subtitles", () => {
    const { result } = setup([]);
    act(() => result.current.stepSelection(1));
    expect(store.get(selectedIdsAtom)).toEqual([]);
  });

  it("toggles comments on the selection", () => {
    const { result } = setup([a, b], ["a"]);
    act(() => result.current.toggleCommentSelection());
    expect(events()[0].comment).toBe(true);
    expect(events()[1].comment).toBe(false);
  });

  it("does nothing to comment without a selection", () => {
    const { result } = setup([a, b]);
    act(() => result.current.toggleCommentSelection());
    expect(events().map((event) => event.comment)).toEqual([false, false]);
  });

  it("sorts subtitles by start time", () => {
    const { result } = setup([b, a]);
    act(() => result.current.sortByTime());
    expect(ids()).toEqual(["a", "b"]);
  });

  it("swaps text and style between two selected subtitles", () => {
    const { result } = setup([a, c], ["a", "c"]);
    act(() => result.current.swapSelection());
    expect(events().map((event) => [event.text, event.style])).toEqual([
      ["!", "Alt"],
      ["Hello", "Default"],
    ]);
  });

  it("notifies when swapping does not have exactly two subtitles", () => {
    const { result } = setup([a, b, c], ["a"]);
    act(() => result.current.swapSelection());
    expect(events()[0].text).toBe("Hello");
    expect(notify).toHaveBeenCalledWith(
      "Select exactly two subtitles to swap.",
    );
  });

  it("inserts a gap between selected subtitles", () => {
    const { result } = setup([a, b], ["a", "b"]);
    act(() => result.current.applyGapToSelection(500, "insert"));
    expect(events()[1].start - events()[0].end).toBeGreaterThan(1000);
  });

  it("applies lead-in and lead-out to the selection", () => {
    const { result } = setup([b], ["b"]);
    act(() => result.current.applyLeadToSelection(100, 200));
    expect(events()[0].start).toBe(1900);
    expect(events()[0].end).toBe(3200);
  });

  it("patches every selected subtitle", () => {
    const { result } = setup([a, b, c], ["a", "b"]);
    act(() => result.current.patchSelection({ layer: 2 }));
    expect(events().map((event) => event.layer)).toEqual([2, 2, 0]);
  });

  it("does nothing to patch without a selection", () => {
    const { result } = setup([a]);
    act(() => result.current.patchSelection({ layer: 2 }));
    expect(events()[0].layer).toBe(0);
  });

  it("moves the active subtitle edge by one frame", () => {
    const { result } = setup([b], ["b"]);
    act(() => result.current.nudgeActiveFrame("start", 1));
    expect(events()[0].start).toBeGreaterThan(b.start);
    expect(events()[0].end).toBe(b.end);
  });

  it("does nothing to nudge without an active subtitle", () => {
    const { result } = setup([b]);
    act(() => result.current.nudgeActiveFrame("end", -1));
    expect(events()[0].end).toBe(b.end);
  });
});

describe("useSubtitleEditing paste variants", () => {
  it("pastes copied .ass subtitles after the active one", async () => {
    const copied = subtitlesToClipboard([b], store.get(scriptAtom));
    clipboard.readText.mockResolvedValue(copied);
    const { result } = setup([a, c], ["a"]);
    await act(async () => {
      await result.current.pasteFromClipboard();
    });
    expect(events().map((event) => event.text)).toEqual([
      "Hello",
      "World",
      "!",
    ]);
    expect(notify).toHaveBeenLastCalledWith("Pasted 1 subtitle(s)");
  });

  it("pastes copied subtitles over the selection", async () => {
    const copied = subtitlesToClipboard([b], store.get(scriptAtom));
    clipboard.readText.mockResolvedValue(copied);
    const { result } = setup([a, c], ["a"]);
    await act(async () => {
      await result.current.pasteOverSelection();
    });
    expect(events()[0].text).toBe("World");
    expect(notify).toHaveBeenLastCalledWith("Pasted over 1 subtitle(s)");
  });

  it("asks for a selection before pasting over", async () => {
    const { result } = setup([a]);
    await act(async () => {
      await result.current.pasteOverSelection();
    });
    expect(notify).toHaveBeenCalledWith("Select subtitles to paste over.");
    expect(clipboard.readText).not.toHaveBeenCalled();
  });

  it("reports when the clipboard has no subtitles to paste over", async () => {
    clipboard.readText.mockResolvedValue("just words");
    const { result } = setup([a], ["a"]);
    await act(async () => {
      await result.current.pasteOverSelection();
    });
    expect(notify).toHaveBeenCalledWith("Clipboard has no .ass subtitles.");
    expect(ids()).toEqual(["a"]);
  });

  it("reports a failed copy and returns false", async () => {
    clipboard.writeText.mockRejectedValue(new Error("denied"));
    const { result } = setup([a], ["a"]);
    let copied = true;
    await act(async () => {
      copied = await result.current.copySelection();
    });
    expect(copied).toBe(false);
    expect(notify).toHaveBeenCalledWith("Could not write to the clipboard.");
  });
});

describe("useSubtitleEditing guard paths", () => {
  it("ignores duplicate and sort actions when there is nothing to act on", () => {
    const { result } = setup([a]);
    act(() => result.current.duplicateSelection());
    act(() => result.current.duplicateSelectionBackward());
    act(() => result.current.sortByTime());
    expect(ids()).toEqual(["a"]);
  });

  it("inserts and selects a preceding subtitle", () => {
    const { result } = setup([a], ["a"]);
    act(() => result.current.insertSubtitleBefore("a"));
    expect(ids()).toHaveLength(2);
    expect(ids()[1]).toBe("a");
    expect(store.get(selectedIdsAtom)).toEqual([ids()[0]]);
  });

  it("does nothing when gap or lead-in edits have no selection", () => {
    const { result } = setup([a, b]);
    const before = events();
    act(() => result.current.applyGapToSelection(500, "insert"));
    act(() => result.current.applyLeadToSelection(100, 200));
    expect(events()).toEqual(before);
  });

  it("nudges only the active subtitle edge by one frame", () => {
    const { result } = setup([a, b], ["a"]);
    act(() => result.current.nudgeActiveFrame("end", 1));
    expect(events()[1]).toMatchObject({ start: 2000, end: 3000 });
    expect(events()[0].end).not.toBe(1000);
  });
});
