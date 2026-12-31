import { MantineProvider } from "@mantine/core";
import { render, screen, waitFor } from "@testing-library/react";
import { createStore, Provider } from "jotai";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { theme } from "@/config/theme";
import { MediaPropertiesDialog } from "@/modules/media/components/MediaPropertiesDialog";
import {
  loadedMediaFileAtom,
  videoResolutionAtom,
} from "@/modules/media/state/media";
import { frameTimesAtom } from "@/modules/media/state/frameTimes";

vi.mock("@/modules/media/utils/media", () => ({
  probeAudioFormat: vi.fn(async () => ({
    sampleRate: 48000,
    channels: 2,
    durationMs: 1000,
  })),
}));

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

const renderWith = (setup: (store: ReturnType<typeof createStore>) => void) => {
  const store = createStore();
  setup(store);
  return render(
    <MantineProvider theme={theme}>
      <Provider store={store}>
        <MediaPropertiesDialog />
      </Provider>
    </MantineProvider>,
  );
};

describe("MediaPropertiesDialog", () => {
  it("asks for a media file when none is loaded", () => {
    renderWith(() => undefined);
    expect(
      screen.getByText("Open a media file to see its properties."),
    ).toBeTruthy();
  });

  it("shows resolution, reduced aspect ratio and audio format", async () => {
    const file = new File(["x"], "clip.mp4", { type: "video/mp4" });
    renderWith((store) => {
      store.set(loadedMediaFileAtom, file);
      store.set(videoResolutionAtom, { x: 1920, y: 1080 });
    });
    expect(screen.getByText("1920 × 1080")).toBeTruthy();
    expect(screen.getByText("16:9")).toBeTruthy();
    expect(screen.getByText("Not available in the browser")).toBeTruthy();
    await waitFor(() =>
      expect(screen.getByText("48000 Hz, 2 channels")).toBeTruthy(),
    );
  });

  it("derives the frame rate from detected frame times", () => {
    const file = new File(["x"], "clip.mp4", { type: "video/mp4" });
    renderWith((store) => {
      store.set(loadedMediaFileAtom, file);
      store.set(frameTimesAtom, [0, 1000 / 24, (2 * 1000) / 24]);
    });
    expect(
      screen.getByText("24.000 fps (from detected frame times)"),
    ).toBeTruthy();
  });
});
