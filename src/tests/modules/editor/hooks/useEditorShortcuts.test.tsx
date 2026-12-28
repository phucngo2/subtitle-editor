import { createStore, Provider } from "jotai";
import { MantineProvider } from "@mantine/core";
import { fireEvent, render, renderHook, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useEditorShortcuts } from "@/modules/editor/hooks/useEditorShortcuts";
import { dialogAtom } from "@/state/ui";
import { MEDIA_ACCEPT } from "@/modules/ass/utils/pickFile";
import { Waveform } from "@/modules/timeline/components/Waveform";
import {
  getPlayheadMs,
  setPlayheadMs,
} from "@/modules/timeline/state/playhead";
import { stepFrame } from "@/modules/timeline/utils/timeline";

const mocks = vi.hoisted(() => ({
  save: vi.fn(),
  saveAs: vi.fn(),
  pickFile: vi.fn(),
}));

vi.mock("@/modules/ass/hooks/useSaveDocument", () => ({
  useSaveDocument: () => ({
    save: mocks.save,
    saveAs: mocks.saveAs,
    unlinkTarget: vi.fn(),
  }),
}));

vi.mock("@/modules/ass/utils/pickFile", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/ass/utils/pickFile")>()),
  pickFile: mocks.pickFile,
}));

vi.mock("wavesurfer.js", () => ({
  default: {
    create: () => ({
      load: vi.fn(() => Promise.resolve()),
      zoom: vi.fn(),
      setOptions: vi.fn(),
      empty: vi.fn(),
      destroy: vi.fn(),
    }),
  },
}));

const makeHookArgs = (activeItem: { start: number; end: number } | null) => ({
  media: {
    stepFrameBy: vi.fn(),
    togglePlayback: vi.fn(),
    seek: vi.fn(),
    openMedia: vi.fn(),
  },
  editing: {
    activeItem,
    events: [],
    stepSelection: vi.fn(),
    insertFollowingSubtitle: vi.fn(),
    copySelection: vi.fn(),
    cutSelection: vi.fn(),
    pasteFromClipboard: vi.fn(),
    selectAll: vi.fn(),
    duplicateSelection: vi.fn(),
    duplicateSelectionBackward: vi.fn(),
    pasteOverSelection: vi.fn(),
    deleteSelection: vi.fn(),
    splitAtPlayhead: vi.fn(),
    joinSelection: vi.fn(),
    playSelection: vi.fn(),
    playSelectionToEnd: vi.fn(),
    playCurrent: vi.fn(),
    patchActive: vi.fn(),
  },
  timeline: { zoomBy: vi.fn() },
  tap: {
    session: null as { lineId: string } | null,
    mark: vi.fn(),
    undo: vi.fn(),
  },
});

type HookArgs = ReturnType<typeof makeHookArgs>;

const setup = (activeItem: { start: number; end: number } | null = null) => {
  const args = makeHookArgs(activeItem);
  const store = createStore();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <Provider store={store}>{children}</Provider>
  );
  const hook = renderHook(() => useEditorShortcuts(args as unknown as never), {
    wrapper,
  });
  return { args: args as HookArgs, hook, store };
};

/** Dispatches on window; returns true when the shortcut was not prevented. */
const press = (
  init: KeyboardEventInit,
  target: Window | Document | Element = window,
): boolean => fireEvent.keyDown(target, init);

beforeEach(() => {
  mocks.save.mockReset();
  mocks.saveAs.mockReset();
});

afterEach(() => {
  document.body.innerHTML = "";
});

describe("useEditorShortcuts", () => {
  it("saves with Ctrl/Cmd+S and Save As with Ctrl/Cmd+Shift+S, even in a text field", () => {
    setup();
    const input = document.createElement("input");
    document.body.appendChild(input);

    expect(press({ key: "s", ctrlKey: true }, input)).toBe(false);
    expect(mocks.save).toHaveBeenCalledTimes(1);

    press({ key: "S", metaKey: true, shiftKey: true });
    expect(mocks.saveAs).toHaveBeenCalledTimes(1);
    expect(mocks.save).toHaveBeenCalledTimes(1);
  });

  it("registers one keydown listener across re-renders", () => {
    const add = vi.spyOn(window, "addEventListener");
    const { hook } = setup();

    hook.rerender();
    hook.rerender();

    const keydownCalls = add.mock.calls.filter(([type]) => type === "keydown");
    expect(keydownCalls).toHaveLength(1);
    add.mockRestore();
  });

  it("moves the selection with Alt+Arrow and steps frames with plain Arrow keys", () => {
    const { args } = setup();

    press({ key: "ArrowDown", altKey: true });
    press({ key: "ArrowUp", altKey: true });
    expect(args.editing.stepSelection.mock.calls).toEqual([[1], [-1]]);

    press({ key: "ArrowRight" });
    press({ key: "ArrowLeft" });
    expect(args.media.stepFrameBy.mock.calls).toEqual([[1], [-1]]);

    // Shift+Arrow is not a frame step, so the browser default is kept.
    expect(press({ key: "ArrowRight", shiftKey: true })).toBe(true);
    expect(args.media.stepFrameBy).toHaveBeenCalledTimes(2);
  });

  it("moves the playhead with arrow keys after clicking the timeline instead of editing text", () => {
    const { args } = setup();
    args.media.stepFrameBy.mockImplementation((direction: 1 | -1) =>
      setPlayheadMs(stepFrame(getPlayheadMs(), 25, direction)),
    );
    render(
      <MantineProvider>
        <Waveform
          hasMedia
          peaks={null}
          spectrum={null}
          showWaveform
          showSpectrum
          durationMs={10000}
          pxPerSecond={100}
          frameRate={25}
          events={[]}
          selectedIds={new Set()}
          draggableId={null}
          onSeek={setPlayheadMs}
          onDraw={vi.fn()}
          onSelect={vi.fn()}
          onTimingChange={vi.fn()}
          onZoomBy={vi.fn()}
        />
      </MantineProvider>,
    );
    const input = document.createElement("textarea");
    document.body.appendChild(input);
    input.focus();
    expect(press({ key: "ArrowRight" }, input)).toBe(true);
    expect(args.media.stepFrameBy).not.toHaveBeenCalled();

    const timeline = screen.getByRole("region", { name: "Subtitle timeline" });
    fireEvent.pointerDown(timeline, {
      button: 0,
      pointerId: 1,
      clientX: 100,
      clientY: 10,
    });
    fireEvent.pointerUp(window, {
      button: 0,
      pointerId: 1,
      clientX: 100,
      clientY: 10,
    });
    expect(document.activeElement).toBe(timeline);
    expect(getPlayheadMs()).toBe(1000);
    expect(press({ key: "ArrowRight" }, timeline)).toBe(false);
    expect(getPlayheadMs()).toBe(1040);
    expect(press({ key: "ArrowLeft" }, timeline)).toBe(false);
    expect(getPlayheadMs()).toBe(1000);
    expect(args.media.stepFrameBy.mock.calls).toEqual([[1], [-1]]);
    setPlayheadMs(0);
  });

  it("inserts a following subtitle on Enter, but leaves Enter on a button alone", () => {
    const { args } = setup();
    press({ key: "Enter" });
    expect(args.editing.insertFollowingSubtitle).toHaveBeenCalledTimes(1);

    const button = document.createElement("button");
    document.body.appendChild(button);
    expect(press({ key: "Enter" }, button)).toBe(true);
    expect(args.editing.insertFollowingSubtitle).toHaveBeenCalledTimes(1);
  });

  it("toggles playback on Space and blurs a focused button so it does not click too", () => {
    const { args } = setup();
    const button = document.createElement("button");
    document.body.appendChild(button);
    button.focus();
    expect(document.activeElement).toBe(button);

    press({ key: " " }, button);
    expect(document.activeElement).not.toBe(button);
    expect(args.media.togglePlayback).toHaveBeenCalledTimes(1);
  });

  it("zooms with Ctrl+Numpad +/- and steps selection with Ctrl+Numpad 8/2 by key code", () => {
    const { args } = setup();
    press({ key: "+", code: "NumpadAdd", ctrlKey: true });
    press({ key: "-", code: "NumpadSubtract", ctrlKey: true });
    expect(args.timeline.zoomBy.mock.calls).toEqual([[1.25], [1 / 1.25]]);

    press({ key: "8", code: "Numpad8", ctrlKey: true });
    press({ key: "2", code: "Numpad2", metaKey: true });
    expect(args.editing.stepSelection.mock.calls).toEqual([[-1], [1]]);
  });

  it.each([
    [{ key: "c", ctrlKey: true }, "copySelection"],
    [{ key: "x", ctrlKey: true }, "cutSelection"],
    [{ key: "v", ctrlKey: true }, "pasteFromClipboard"],
    [{ key: "a", ctrlKey: true }, "selectAll"],
    [{ key: "d", ctrlKey: true }, "duplicateSelection"],
    [{ key: "Delete", ctrlKey: true }, "deleteSelection"],
    [{ key: "Backspace", metaKey: true }, "deleteSelection"],
  ] as const)("maps %o to editing.%s", (init, action) => {
    const { args } = setup();
    expect(press({ ...init })).toBe(false);
    expect(args.editing[action]).toHaveBeenCalledTimes(1);
  });

  it("splits at the playhead on S only, leaving Ctrl+D for duplicate", () => {
    const { args } = setup();
    press({ key: "s" });
    expect(args.editing.splitAtPlayhead).toHaveBeenCalledTimes(1);

    expect(press({ key: "d", ctrlKey: true })).toBe(false);
    expect(args.editing.splitAtPlayhead).toHaveBeenCalledTimes(1);
    expect(args.editing.duplicateSelection).toHaveBeenCalledTimes(1);
  });

  it("opens Find on Ctrl+F and runs duplicate-backward and paste-over on Ctrl+Shift+D and Ctrl+Shift+V", () => {
    const { args, store } = setup();
    press({ key: "f", ctrlKey: true });
    expect(store.get(dialogAtom)).toBe("find");

    press({ key: "D", ctrlKey: true, shiftKey: true });
    expect(args.editing.duplicateSelectionBackward).toHaveBeenCalledTimes(1);
    expect(args.editing.duplicateSelection).not.toHaveBeenCalled();

    press({ key: "V", ctrlKey: true, shiftKey: true });
    expect(args.editing.pasteOverSelection).toHaveBeenCalledTimes(1);
  });

  it("opens the media picker on Ctrl/Cmd+O and loads the chosen file", async () => {
    const file = new File(["x"], "clip.mp4", { type: "video/mp4" });
    mocks.pickFile.mockResolvedValueOnce(file);
    const { args } = setup();

    press({ key: "o", metaKey: true });
    await vi.waitFor(() =>
      expect(args.media.openMedia).toHaveBeenCalledWith(file),
    );
    expect(mocks.pickFile).toHaveBeenCalledWith(MEDIA_ACCEPT);
  });

  it("seeks to the active subtitle start (1) or end (2), and ignores them without one", () => {
    const withItem = setup({ start: 1000, end: 2500 });
    press({ key: "1", ctrlKey: true });
    press({ key: "2", ctrlKey: true });
    expect(withItem.args.media.seek.mock.calls).toEqual([[1000], [2500]]);
    withItem.hook.unmount();

    const withoutItem = setup(null);
    // The binding is owned by the app, so it is consumed even when there is nothing to seek.
    expect(press({ key: "1", ctrlKey: true })).toBe(false);
    expect(withoutItem.args.media.seek).not.toHaveBeenCalled();
  });

  it("ignores editor shortcuts while typing in a field or a dialog", () => {
    const { args } = setup();
    const input = document.createElement("input");
    const dialog = document.createElement("div");
    dialog.setAttribute("role", "dialog");
    const inside = document.createElement("span");
    dialog.appendChild(inside);
    document.body.append(input, dialog);

    expect(press({ key: "ArrowRight" }, input)).toBe(true);
    expect(press({ key: "a", ctrlKey: true }, inside)).toBe(true);
    expect(args.media.stepFrameBy).not.toHaveBeenCalled();
    expect(args.editing.selectAll).not.toHaveBeenCalled();
  });

  it("removes the keydown listener on unmount", () => {
    const { args, hook } = setup();
    hook.unmount();
    press({ key: "ArrowRight" });
    expect(args.media.stepFrameBy).not.toHaveBeenCalled();
  });

  it("marks and undoes karaoke tap timing only while a session runs", () => {
    const { args, hook } = setup();
    expect(press({ key: "m" })).toBe(true);
    expect(press({ key: "Backspace" })).toBe(true);
    expect(args.tap.mark).not.toHaveBeenCalled();

    args.tap.session = { lineId: "a" };
    hook.rerender();
    press({ key: "m" });
    press({ key: "Backspace" });
    expect(args.tap.mark).toHaveBeenCalledTimes(1);
    expect(args.tap.undo).toHaveBeenCalledTimes(1);
  });
});
