import { MantineProvider } from "@mantine/core";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createStore, Provider } from "jotai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { theme } from "@/config/theme";
import { KeyframesDialog } from "@/modules/media/components/KeyframesDialog";
import {
  keyframesAtom,
  showKeyframesAtom,
  snapToKeyframesAtom,
} from "@/modules/media/state/keyframes";
import { frameRateAtom } from "@/modules/timeline/state/frameRate";
import {
  canDetectKeyframes,
  detectKeyframesFromVideo,
} from "@/modules/media/utils/keyframeDetection";
import { dialogAtom } from "@/state/ui";

vi.mock("@/modules/media/utils/keyframeDetection", () => ({
  canDetectKeyframes: vi.fn(),
  detectKeyframesFromVideo: vi.fn(),
}));

const renderDialog = (keyframes: number[] = []) => {
  const store = createStore();
  store.set(keyframesAtom, keyframes);
  store.set(frameRateAtom, 25);
  store.set(dialogAtom, "keyframes");
  render(
    <Provider store={store}>
      <MantineProvider theme={theme} env="test">
        <KeyframesDialog />
      </MantineProvider>
    </Provider>,
  );
  return store;
};

const fileInput = () =>
  document.querySelector<HTMLInputElement>('input[type="file"]')!;

const clearButton = () =>
  screen.getByRole("button", { name: "Clear keyframes" }) as HTMLButtonElement;

describe("KeyframesDialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.mocked(canDetectKeyframes).mockReturnValue(true);
    vi.mocked(detectKeyframesFromVideo).mockResolvedValue([]);
  });

  it("shows the loaded count and the frame rate used for conversion", () => {
    renderDialog([1000, 2000]);

    expect(screen.getByText("2 keyframes loaded")).toBeTruthy();
    expect(screen.getByText(/\(25 fps\)/)).toBeTruthy();
    expect(clearButton().disabled).toBe(false);
  });

  it("imports frame numbers from a text file, converting them to milliseconds", async () => {
    const store = renderDialog();
    const file = new File(["# header\n1\n\n50\nnot a frame\n50\n"], "kf.txt", {
      type: "text/plain",
    });

    await userEvent.upload(fileInput(), file);

    await waitFor(() => expect(store.get(keyframesAtom)).toEqual([40, 2000]));
    expect(
      screen.getByText("Loaded 2 keyframes. Skipped 1 invalid lines."),
    ).toBeTruthy();
  });

  it("reports a clean import without skipped lines", async () => {
    renderDialog();
    const file = new File(["25\n"], "kf.txt", { type: "text/plain" });

    await userEvent.upload(fileInput(), file);

    expect(await screen.findByText("Loaded 1 keyframes.")).toBeTruthy();
  });

  it("clears the keyframes", async () => {
    const store = renderDialog([1000, 2000]);

    await userEvent.click(clearButton());

    expect(store.get(keyframesAtom)).toEqual([]);
    expect(clearButton().disabled).toBe(true);
  });

  it("detects keyframes from the video", async () => {
    vi.mocked(detectKeyframesFromVideo).mockResolvedValue([1500, 3000]);
    const store = renderDialog();

    await userEvent.click(
      screen.getByRole("button", { name: "Detect from video" }),
    );

    expect(store.get(keyframesAtom)).toEqual([1500, 3000]);
    expect(await screen.findByText("Detected 2 keyframes.")).toBeTruthy();
  });

  it("keeps the current keyframes when the video picker is cancelled", async () => {
    vi.mocked(detectKeyframesFromVideo).mockResolvedValue(null);
    const store = renderDialog([1000]);

    await userEvent.click(
      screen.getByRole("button", { name: "Detect from video" }),
    );

    await waitFor(() =>
      expect(
        (
          screen.getByRole("button", {
            name: "Detect from video",
          }) as HTMLButtonElement
        ).disabled,
      ).toBe(false),
    );
    expect(store.get(keyframesAtom)).toEqual([1000]);
    expect(screen.queryByText(/^Detected/)).toBeNull();
  });

  it("shows why detection failed", async () => {
    vi.mocked(detectKeyframesFromVideo).mockRejectedValue(
      new Error("ffprobe not found"),
    );
    renderDialog();

    await userEvent.click(
      screen.getByRole("button", { name: "Detect from video" }),
    );

    expect(await screen.findByText("Error: ffprobe not found")).toBeTruthy();
  });

  it("hides detection when the app cannot run ffprobe", () => {
    vi.mocked(canDetectKeyframes).mockReturnValue(false);
    renderDialog();

    expect(
      screen.queryByRole("button", { name: "Detect from video" }),
    ).toBeNull();
  });

  it("toggles the timeline keyframe markers and edge snapping", async () => {
    const store = renderDialog();

    await userEvent.click(
      screen.getByLabelText("Show keyframes on the timeline"),
    );
    await userEvent.click(
      screen.getByLabelText("Snap subtitle edges to keyframes"),
    );

    expect(store.get(showKeyframesAtom)).toBe(false);
    expect(store.get(snapToKeyframesAtom)).toBe(false);
  });

  it("closes the dialog when Done is clicked", async () => {
    const store = renderDialog();

    await userEvent.click(screen.getByRole("button", { name: "Done" }));

    expect(store.get(dialogAtom)).toBeNull();
  });
});
