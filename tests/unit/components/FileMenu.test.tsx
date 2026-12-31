import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createStore, Provider } from "jotai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { theme } from "@/config/theme";
import { FileMenu } from "@/components/FileMenu";
import {
  audioTrackFileAtom,
  loadedMediaFileAtom,
  mediaCloseRequestAtom,
  pendingAudioFileAtom,
  pendingMediaFileAtom,
} from "@/modules/media/state/media";
import { scriptAtom } from "@/modules/ass/state/script";
import {
  createEmptyScript,
  createSubtitleItem,
  serializeAss,
} from "@/modules/ass/utils/ass";
import { SUBTITLE_IMPORT_ACCEPT } from "@/modules/ass/utils/cues";
import { notify } from "@/helpers/notify";
import { dialogAtom } from "@/state/ui";

const saveMocks = vi.hoisted(() => ({
  save: vi.fn(),
  saveAs: vi.fn(),
  unlinkTarget: vi.fn(),
}));

vi.mock("@/modules/ass/hooks/useSaveDocument", () => ({
  useSaveDocument: () => saveMocks,
}));

vi.mock("@/helpers/notify", () => ({ notify: vi.fn() }));

const pickMocks = vi.hoisted(() => ({ pickFile: vi.fn() }));

vi.mock("@/modules/ass/utils/pickFile", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/ass/utils/pickFile")>()),
  pickFile: pickMocks.pickFile,
}));

const seedStore = () => {
  const store = createStore();
  store.set(scriptAtom, {
    ...createEmptyScript(),
    events: [createSubtitleItem({ id: "a", start: 0, end: 1000, text: "Hi" })],
  });
  return store;
};

const renderMenu = (store = seedStore()) => {
  render(
    <Provider store={store}>
      <MantineProvider theme={theme} env="test">
        <FileMenu />
      </MantineProvider>
    </Provider>,
  );
  return store;
};

const openMenu = async () => {
  await userEvent.hover(screen.getByRole("button", { name: "File" }));
  await screen.findByRole("menuitem", { name: /^New/ });
};

const fileInput = (accept: string) =>
  document.querySelector<HTMLInputElement>(
    `input[type="file"][accept="${accept}"]`,
  )!;

describe("FileMenu", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("opens Script Properties from the menu", async () => {
    const store = renderMenu();
    await openMenu();

    await userEvent.click(
      screen.getByRole("menuitem", { name: "Script Properties" }),
    );

    expect(store.get(dialogAtom)).toBe("scriptProperties");
  });

  it("starts a new script and unlinks the saved file target", async () => {
    const store = renderMenu();

    await openMenu();
    await userEvent.click(screen.getByRole("menuitem", { name: /^New/ }));

    expect(store.get(scriptAtom).events).toEqual([]);
    expect(saveMocks.unlinkTarget).toHaveBeenCalledTimes(1);
  });

  it("runs Save and Save As from the menu", async () => {
    renderMenu();

    await openMenu();
    await userEvent.click(
      screen.getByRole("menuitem", { name: "Save As Ctrl/Cmd + Shift + S" }),
    );
    expect(saveMocks.saveAs).toHaveBeenCalledTimes(1);

    await openMenu();
    await userEvent.click(
      screen.getByRole("menuitem", { name: "Save Ctrl/Cmd + S" }),
    );
    expect(saveMocks.save).toHaveBeenCalledTimes(1);
  });

  it("hands the chosen media file to the editor", async () => {
    const store = renderMenu();
    const media = new File(["data"], "clip.mp4", { type: "video/mp4" });
    pickMocks.pickFile.mockResolvedValueOnce(media);

    await openMenu();
    await userEvent.click(screen.getByRole("menuitem", { name: /Open media/ }));

    expect(pickMocks.pickFile).toHaveBeenCalledWith("video/*,audio/*");
    expect(store.get(pendingMediaFileAtom)).toBe(media);
  });

  it("attaches an audio file as a separate track through Open audio track", async () => {
    const store = seedStore();
    store.set(
      loadedMediaFileAtom,
      new File(["data"], "clip.mp4", { type: "video/mp4" }),
    );
    renderMenu(store);
    const track = new File(["data"], "voice.wav", { type: "audio/wav" });
    pickMocks.pickFile.mockResolvedValueOnce(track);

    await openMenu();
    await userEvent.click(
      screen.getByRole("menuitem", { name: "Open audio track" }),
    );

    expect(store.get(pendingAudioFileAtom)).toBe(track);
    expect(store.get(pendingMediaFileAtom)).toBeNull();
  });

  it("disables the close and open-audio items when nothing is loaded", async () => {
    renderMenu();

    await openMenu();

    for (const name of [
      "Open audio track",
      "Close video",
      "Close audio track",
    ]) {
      const item = screen.getByRole("menuitem", { name });
      expect((item as HTMLButtonElement).disabled).toBe(true);
    }
  });

  it("asks the player to close the audio track or the video", async () => {
    const store = seedStore();
    store.set(loadedMediaFileAtom, new File(["v"], "clip.mp4"));
    store.set(audioTrackFileAtom, new File(["a"], "voice.wav"));
    renderMenu(store);

    await openMenu();
    await userEvent.click(
      screen.getByRole("menuitem", { name: "Close audio track" }),
    );
    expect(store.get(mediaCloseRequestAtom)).toBe("audio");

    await openMenu();
    await userEvent.click(
      screen.getByRole("menuitem", { name: "Close video" }),
    );
    expect(store.get(mediaCloseRequestAtom)).toBe("video");
  });

  it("imports an .ass file and reports how many subtitles it contains", async () => {
    const store = renderMenu();
    const content = serializeAss({
      ...createEmptyScript(),
      events: [
        createSubtitleItem({ id: "x", start: 0, end: 1000, text: "One" }),
        createSubtitleItem({ id: "y", start: 1000, end: 2000, text: "Two" }),
      ],
    });
    const file = new File([content], "movie.ass", { type: "text/x-ass" });

    await openMenu();
    await userEvent.upload(fileInput(SUBTITLE_IMPORT_ACCEPT), file);

    expect(store.get(scriptAtom).events.map((event) => event.text)).toEqual([
      "One",
      "Two",
    ]);
    expect(notify).toHaveBeenCalledWith("Imported movie.ass (2 subtitles)");
  });

  it("reports a clear error when the imported file cannot be parsed", async () => {
    const store = renderMenu();
    const broken = [
      "[Events]",
      "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
      "Dialogue: 0,not-a-time,0:00:02.00,Default,,0,0,0,,Broken",
    ].join("\n");
    const file = new File([broken], "broken.ass", { type: "text/x-ass" });
    const before = store.get(scriptAtom);

    await openMenu();
    await userEvent.upload(fileInput(SUBTITLE_IMPORT_ACCEPT), file);

    expect(notify).toHaveBeenCalledWith(
      expect.stringMatching(/^Import failed: Invalid ASS time/),
    );
    expect(store.get(scriptAtom)).toBe(before);
  });

  it("imports an .srt file onto the current style library", async () => {
    const store = renderMenu();
    const styles = [{ ...store.get(scriptAtom).styles[0], Name: "Main" }];
    store.set(scriptAtom, { ...store.get(scriptAtom), styles });
    const srt = "1\n00:00:01,000 --> 00:00:02,500\n<i>Hi</i>\nthere\n";
    const file = new File([srt], "episode.srt", {
      type: "application/x-subrip",
    });

    await openMenu();
    await userEvent.upload(fileInput(SUBTITLE_IMPORT_ACCEPT), file);

    const script = store.get(scriptAtom);
    expect(script.styles.map((style) => style.Name)).toEqual(["Main"]);
    expect(script.events).toMatchObject([
      { start: 1000, end: 2500, style: "Main", text: "{\\i1}Hi{\\i0}\\Nthere" },
    ]);
    expect(notify).toHaveBeenCalledWith("Imported episode.srt (1 subtitles)");
  });
});
