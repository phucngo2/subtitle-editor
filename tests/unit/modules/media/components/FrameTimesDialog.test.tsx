import { MantineProvider } from "@mantine/core";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createStore, Provider } from "jotai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { theme } from "@/config/theme";
import { FrameTimesDialog } from "@/modules/media/components/FrameTimesDialog";
import { frameTimesAtom } from "@/modules/media/state/frameTimes";
import {
  canDetectFrameTimes,
  detectFrameTimesFromVideo,
} from "@/modules/media/utils/frameTimes";
import { dialogAtom } from "@/state/ui";

vi.mock("@/modules/media/utils/frameTimes", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@/modules/media/utils/frameTimes")
  >()),
  canDetectFrameTimes: vi.fn(),
  detectFrameTimesFromVideo: vi.fn(),
}));

const renderDialog = (frameTimes: number[] = []) => {
  const store = createStore();
  store.set(frameTimesAtom, frameTimes);
  store.set(dialogAtom, "frameTimes");
  render(
    <Provider store={store}>
      <MantineProvider theme={theme} env="test">
        <FrameTimesDialog />
      </MantineProvider>
    </Provider>,
  );
  return store;
};

const fileInput = () =>
  document.querySelector<HTMLInputElement>('input[type="file"]')!;

const clearButton = () =>
  screen.getByRole("button", {
    name: "Clear frame times",
  }) as HTMLButtonElement;

describe("FrameTimesDialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(canDetectFrameTimes).mockReturnValue(true);
    vi.mocked(detectFrameTimesFromVideo).mockResolvedValue([]);
  });

  it("shows how many frame times are loaded", () => {
    renderDialog([0, 42]);

    expect(screen.getByText("2 frame times loaded")).toBeTruthy();
    expect(clearButton().disabled).toBe(false);
  });

  it("imports an Aegisub timecodes file, sorted and without duplicates", async () => {
    const store = renderDialog();
    const file = new File(
      ["# timecode format v2\n40\n0\n40\nbad line\n"],
      "video.tmcd",
      { type: "text/plain" },
    );

    await userEvent.upload(fileInput(), file);

    await waitFor(() => expect(store.get(frameTimesAtom)).toEqual([0, 40]));
    expect(
      screen.getByText("Loaded 2 frame times. Skipped 1 invalid lines."),
    ).toBeTruthy();
  });

  it("clears the frame times", async () => {
    const store = renderDialog([0, 40]);

    await userEvent.click(clearButton());

    expect(store.get(frameTimesAtom)).toEqual([]);
    expect(screen.getByText("0 frame times loaded")).toBeTruthy();
    expect(clearButton().disabled).toBe(true);
  });

  it("reads the frame times from the video", async () => {
    vi.mocked(detectFrameTimesFromVideo).mockResolvedValue([0, 41.7]);
    const store = renderDialog();

    await userEvent.click(
      screen.getByRole("button", { name: "Read from video" }),
    );

    expect(store.get(frameTimesAtom)).toEqual([0, 41.7]);
    expect(await screen.findByText("Read 2 frame times.")).toBeTruthy();
  });

  it("keeps the current times when the video picker is cancelled", async () => {
    vi.mocked(detectFrameTimesFromVideo).mockResolvedValue(null);
    const store = renderDialog([0]);

    await userEvent.click(
      screen.getByRole("button", { name: "Read from video" }),
    );

    await waitFor(() =>
      expect(
        (
          screen.getByRole("button", {
            name: "Read from video",
          }) as HTMLButtonElement
        ).disabled,
      ).toBe(false),
    );
    expect(store.get(frameTimesAtom)).toEqual([0]);
  });

  it("shows why reading the video failed", async () => {
    vi.mocked(detectFrameTimesFromVideo).mockRejectedValue(
      new Error("ffprobe failed"),
    );
    renderDialog();

    await userEvent.click(
      screen.getByRole("button", { name: "Read from video" }),
    );

    expect(await screen.findByText("Error: ffprobe failed")).toBeTruthy();
  });

  it("hides the video option when the app cannot run ffprobe", () => {
    vi.mocked(canDetectFrameTimes).mockReturnValue(false);
    renderDialog();

    expect(
      screen.queryByRole("button", { name: "Read from video" }),
    ).toBeNull();
  });

  it("closes the dialog when Done is clicked", async () => {
    const store = renderDialog();

    await userEvent.click(screen.getByRole("button", { name: "Done" }));

    expect(store.get(dialogAtom)).toBeNull();
  });
});
