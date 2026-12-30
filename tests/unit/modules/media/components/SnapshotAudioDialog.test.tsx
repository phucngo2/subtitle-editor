import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createStore, Provider } from "jotai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { theme } from "@/config/theme";
import { SnapshotAudioDialog } from "@/modules/media/components/SnapshotAudioDialog";
import { hardwareDecodingAtom } from "@/modules/settings/state/preferences";
import { setPlayheadMs } from "@/modules/timeline/state/playhead";
import { dialogAtom } from "@/state/ui";
import {
  canExportMedia,
  extractAudio,
  exportSnapshot,
  pickAudioPath,
  pickMediaSource,
  pickSnapshotPath,
} from "@/modules/media/utils/exportMedia";

vi.mock("@/modules/media/utils/exportMedia", () => ({
  canExportMedia: vi.fn(),
  extractAudio: vi.fn(),
  exportSnapshot: vi.fn(),
  pickAudioPath: vi.fn(),
  pickMediaSource: vi.fn(),
  pickSnapshotPath: vi.fn(),
}));

const renderDialog = (hardwareDecoding = false) => {
  const store = createStore();
  store.set(dialogAtom, "snapshotAudio");
  store.set(hardwareDecodingAtom, hardwareDecoding);
  render(
    <Provider store={store}>
      <MantineProvider theme={theme} env="test">
        <SnapshotAudioDialog />
      </MantineProvider>
    </Provider>,
  );
  return store;
};

const button = (name: string) =>
  screen.getByRole("button", { name }) as HTMLButtonElement;

describe("SnapshotAudioDialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(canExportMedia).mockReturnValue(true);
    vi.mocked(pickMediaSource).mockResolvedValue("/videos/movie.mkv");
    vi.mocked(pickSnapshotPath).mockResolvedValue("/out/frame.png");
    vi.mocked(pickAudioPath).mockResolvedValue("/out/audio.wav");
    vi.mocked(exportSnapshot).mockResolvedValue(undefined);
    vi.mocked(extractAudio).mockResolvedValue(undefined);
    setPlayheadMs(0);
  });

  it("shows the playhead time and asks for a video when none is chosen", () => {
    setPlayheadMs(61_500);
    renderDialog();

    expect(screen.getByText("Playhead: 1:01.500")).toBeTruthy();
    expect(
      screen.getByText(/No video chosen yet/, { exact: false }),
    ).toBeTruthy();
  });

  it("disables both actions when media export is unavailable", () => {
    vi.mocked(canExportMedia).mockReturnValue(false);
    renderDialog();

    expect(button("Save audio").disabled).toBe(true);
    expect(button("Save snapshot").disabled).toBe(true);
  });

  it("saves a snapshot at the playhead and shows the saved path", async () => {
    setPlayheadMs(2_500.4);
    renderDialog();

    await userEvent.click(button("Save snapshot"));

    expect(exportSnapshot).toHaveBeenCalledWith(
      "/videos/movie.mkv",
      2500.4,
      "/out/frame.png",
      false,
    );
    expect(await screen.findByText("Saved /out/frame.png")).toBeTruthy();
    expect(screen.getByText(/movie\.mkv/)).toBeTruthy();
  });

  it("passes the hardware decoding setting to the snapshot export", async () => {
    renderDialog(true);

    await userEvent.click(button("Save snapshot"));

    expect(exportSnapshot).toHaveBeenCalledWith(
      "/videos/movie.mkv",
      0,
      "/out/frame.png",
      true,
    );
  });

  it("reuses the chosen source for later actions", async () => {
    renderDialog();

    await userEvent.click(button("Save snapshot"));
    await screen.findByText("Saved /out/frame.png");
    await userEvent.click(button("Save audio"));

    expect(pickMediaSource).toHaveBeenCalledTimes(1);
    expect(extractAudio).toHaveBeenCalledWith(
      "/videos/movie.mkv",
      "/out/audio.wav",
    );
    expect(await screen.findByText("Saved /out/audio.wav")).toBeTruthy();
  });

  it("does nothing when the source picker is cancelled", async () => {
    vi.mocked(pickMediaSource).mockResolvedValue(null);
    renderDialog();

    await userEvent.click(button("Save audio"));

    expect(pickAudioPath).not.toHaveBeenCalled();
    expect(extractAudio).not.toHaveBeenCalled();
    expect(
      screen.getByText(/No video chosen yet/, { exact: false }),
    ).toBeTruthy();
  });

  it("does not export when the save dialog is cancelled", async () => {
    vi.mocked(pickSnapshotPath).mockResolvedValue(null);
    renderDialog();

    await userEvent.click(button("Save snapshot"));

    expect(exportSnapshot).not.toHaveBeenCalled();
    expect(screen.queryByText(/^Saved /)).toBeNull();
  });

  it("shows the error when the export fails", async () => {
    vi.mocked(extractAudio).mockRejectedValue(new Error("ffmpeg not found"));
    renderDialog();

    await userEvent.click(button("Save audio"));

    expect(await screen.findByText("Error: ffmpeg not found")).toBeTruthy();
  });

  it("closes the dialog when Done is clicked", async () => {
    const store = renderDialog();

    await userEvent.click(button("Done"));

    expect(store.get(dialogAtom)).toBeNull();
  });
});
