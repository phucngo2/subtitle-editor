import { MantineProvider } from "@mantine/core";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createStore, Provider } from "jotai";
import { toolbarItemsAtom } from "@/state/layout";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { theme } from "@/config/theme";
import { frameRateAtom } from "@/modules/timeline/state/frameRate";
import { scriptAtom } from "@/modules/ass/state/script";
import { EditorToolbar } from "@/modules/editor/components/EditorToolbar";
import type { MediaPlayback } from "@/modules/media/hooks/useMediaPlayback";
import type { SubtitleEditing } from "@/modules/editor/hooks/useSubtitleEditing";
import type { Timeline } from "@/modules/timeline/hooks/useTimeline";
import { createEmptyScript, createSubtitleItem } from "@/modules/ass/utils/ass";

const makeEditing = (overrides: Partial<SubtitleEditing> = {}) =>
  ({
    selectedIds: [],
    addSubtitle: vi.fn(),
    copySelection: vi.fn(() => Promise.resolve()),
    cutSelection: vi.fn(() => Promise.resolve()),
    pasteFromClipboard: vi.fn(() => Promise.resolve()),
    deleteSelection: vi.fn(),
    ...overrides,
  }) as unknown as SubtitleEditing;

const makeMedia = () =>
  ({
    openMedia: vi.fn(() => Promise.resolve()),
  }) as unknown as MediaPlayback;

const makeTimeline = () =>
  ({
    zoomBy: vi.fn(),
  }) as unknown as Timeline;

const renderToolbar = ({
  store = createStore(),
  editing = makeEditing(),
  media = makeMedia(),
  timeline = makeTimeline(),
}: {
  store?: ReturnType<typeof createStore>;
  editing?: SubtitleEditing;
  media?: MediaPlayback;
  timeline?: Timeline;
} = {}) => {
  const utils = render(
    <Provider store={store}>
      <MantineProvider theme={theme}>
        <EditorToolbar media={media} editing={editing} timeline={timeline} />
      </MantineProvider>
    </Provider>,
  );
  return { ...utils, store, editing, media, timeline };
};

const seedScript = (store: ReturnType<typeof createStore>) => {
  store.set(scriptAtom, {
    ...createEmptyScript(),
    events: [createSubtitleItem({ id: "a", start: 0, end: 1000, text: "Hi" })],
  });
};

describe("EditorToolbar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("undoes an edit and then redoes it", async () => {
    const store = createStore();
    seedScript(store);
    renderToolbar({ store });

    const undo = screen.getByRole("button", { name: "Undo" });
    const redo = screen.getByRole("button", { name: "Redo" });
    expect((undo as HTMLButtonElement).disabled).toBe(false);
    expect((redo as HTMLButtonElement).disabled).toBe(true);

    await userEvent.click(undo);
    expect(store.get(scriptAtom).events).toHaveLength(0);
    expect((redo as HTMLButtonElement).disabled).toBe(false);

    await userEvent.click(redo);
    expect(store.get(scriptAtom).events).toHaveLength(1);
  });

  it("disables undo when there is no history", () => {
    renderToolbar();

    expect(
      (screen.getByRole("button", { name: "Undo" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });

  it("enables clipboard and delete actions only when subtitles are selected", async () => {
    const { editing } = renderToolbar({
      editing: makeEditing({ selectedIds: ["a", "b"] }),
    });

    expect(screen.getByText("2 subtitle(s) selected.")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Copy" }));
    await userEvent.click(screen.getByRole("button", { name: "Cut" }));
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));

    expect(editing.copySelection).toHaveBeenCalledOnce();
    expect(editing.cutSelection).toHaveBeenCalledOnce();
    expect(editing.deleteSelection).toHaveBeenCalledOnce();
  });

  it("keeps copy, cut and delete disabled with an empty selection", () => {
    renderToolbar();

    for (const name of ["Copy", "Cut", "Delete"]) {
      expect(
        (screen.getByRole("button", { name }) as HTMLButtonElement).disabled,
      ).toBe(true);
    }
  });

  it("adds, pastes and zooms the timeline from their buttons", async () => {
    const { editing, timeline } = renderToolbar();

    await userEvent.click(screen.getByRole("button", { name: "Add subtitle" }));
    await userEvent.click(screen.getByRole("button", { name: "Paste" }));
    await userEvent.click(screen.getByRole("button", { name: "Zoom in" }));
    await userEvent.click(screen.getByRole("button", { name: "Zoom out" }));

    expect(editing.addSubtitle).toHaveBeenCalledOnce();
    expect(editing.pasteFromClipboard).toHaveBeenCalledOnce();
    expect(timeline.zoomBy).toHaveBeenNthCalledWith(1, 1.25);
    expect(timeline.zoomBy).toHaveBeenNthCalledWith(2, 1 / 1.25);
  });

  it("opens the chosen media file", async () => {
    const { media, container } = renderToolbar();
    const file = new File(["data"], "clip.mp4", { type: "video/mp4" });
    const input = container.querySelector('input[type="file"]');
    if (!(input instanceof HTMLInputElement)) throw new Error("no file input");

    await userEvent.upload(input, file);

    expect(media.openMedia).toHaveBeenCalledWith(file);
  });

  it("stores a positive frame rate and ignores an empty value", () => {
    const store = createStore();
    renderToolbar({ store });
    const frameRate = screen.getByRole("textbox", { name: "Frame rate" });

    fireEvent.change(frameRate, { target: { value: "25" } });
    expect(store.get(frameRateAtom)).toBe(25);

    fireEvent.change(frameRate, { target: { value: "" } });
    expect(store.get(frameRateAtom)).toBe(25);
  });

  it("shows only the control bar items turned on in settings", () => {
    const store = createStore();
    store.set(toolbarItemsAtom, ["undoRedo", "selection"]);
    renderToolbar({ store });

    expect(screen.getByRole("button", { name: "Undo" })).toBeTruthy();
    expect(screen.getByText(/subtitle\(s\) selected/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Open media" })).toBeNull();
    expect(screen.queryByRole("textbox", { name: "Frame rate" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
  });
});
