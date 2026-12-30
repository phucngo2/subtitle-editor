import { MantineProvider } from "@mantine/core";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createStore, Provider } from "jotai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import packageJson from "../../../../../package.json";
import { theme } from "@/config/theme";
import { UpdateSettings } from "@/modules/settings/components/UpdateSettings";
import {
  latestVersionAtom,
  updateCheckEnabledAtom,
  updateInstallAtom,
} from "@/modules/update/state/update";
import { checkForUpdate } from "@/modules/update/utils/update";
import {
  canManageFfmpeg,
  downloadFfmpeg,
  getFfmpegStatus,
  type FfmpegProgress,
} from "@/modules/media/utils/ffmpeg";
import { notify } from "@/helpers/notify";

vi.mock("@/modules/update/utils/update", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/update/utils/update")>()),
  checkForUpdate: vi.fn(),
}));
vi.mock("@/modules/media/utils/ffmpeg", () => ({
  canManageFfmpeg: vi.fn(() => false),
  getFfmpegStatus: vi.fn(),
  downloadFfmpeg: vi.fn(),
}));
vi.mock("@/helpers/notify", () => ({ notify: vi.fn() }));

const renderSettings = (store = createStore()) => {
  render(
    <Provider store={store}>
      <MantineProvider theme={theme}>
        <UpdateSettings />
      </MantineProvider>
    </Provider>,
  );
  return store;
};

const checkButton = () =>
  screen.getByRole("button", { name: "Check for updates" });

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(checkForUpdate).mockResolvedValue(null);
  vi.mocked(canManageFfmpeg).mockReturnValue(false);
  vi.mocked(getFfmpegStatus).mockResolvedValue({
    ffmpegPath: null,
    ffprobePath: null,
    downloaded: false,
  });
});

describe("UpdateSettings: version check", () => {
  it("shows the running version and no status before a check", () => {
    renderSettings();

    expect(screen.getByText(`Version ${packageJson.version}`)).toBeTruthy();
    expect(screen.queryByText("You're up to date.")).toBeNull();
    expect(screen.queryByRole("button", { name: "Install update" })).toBeNull();
  });

  it("reports up to date when the check finds no newer release", async () => {
    renderSettings();

    await userEvent.click(checkButton());

    expect(await screen.findByText("You're up to date.")).toBeTruthy();
    expect(checkForUpdate).toHaveBeenCalledTimes(1);
  });

  it("reports the new version and offers an install when one is found", async () => {
    vi.mocked(checkForUpdate).mockResolvedValue({
      version: "99.0.0",
      install: vi.fn(async () => {}),
    });
    renderSettings();

    await userEvent.click(checkButton());

    expect(
      await screen.findByText("Version 99.0.0 is available."),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Install update" })).toBeTruthy();
  });

  it("shows the available version without an install button on mobile", async () => {
    vi.mocked(checkForUpdate).mockResolvedValue({ version: "99.0.0" });
    renderSettings();

    await userEvent.click(checkButton());

    expect(
      await screen.findByText("Version 99.0.0 is available."),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Install update" })).toBeNull();
  });

  it("clears the available state when a later check finds nothing", async () => {
    const store = createStore();
    store.set(latestVersionAtom, "99.0.0");
    store.set(updateInstallAtom, { install: vi.fn(async () => {}) });
    renderSettings(store);
    expect(screen.getByText("Version 99.0.0 is available.")).toBeTruthy();

    vi.mocked(checkForUpdate).mockResolvedValue(null);
    await userEvent.click(checkButton());

    expect(await screen.findByText("You're up to date.")).toBeTruthy();
    expect(screen.queryByText("Version 99.0.0 is available.")).toBeNull();
    expect(store.get(latestVersionAtom)).toBeNull();
    expect(store.get(updateInstallAtom)).toBeNull();
  });

  it("installs the update and keeps the button loading when it succeeds", async () => {
    const install = vi.fn(async () => {});
    vi.mocked(checkForUpdate).mockResolvedValue({ version: "99.0.0", install });
    renderSettings();
    await userEvent.click(checkButton());

    await userEvent.click(
      await screen.findByRole("button", { name: "Install update" }),
    );

    expect(install).toHaveBeenCalledTimes(1);
    expect(notify).not.toHaveBeenCalled();
  });

  it("notifies and re-enables the install button when installing fails", async () => {
    const install = vi.fn(async () => {
      throw new Error("disk full");
    });
    vi.mocked(checkForUpdate).mockResolvedValue({ version: "99.0.0", install });
    renderSettings();
    await userEvent.click(checkButton());

    await userEvent.click(
      await screen.findByRole("button", { name: "Install update" }),
    );

    await waitFor(() =>
      expect(notify).toHaveBeenCalledWith(
        "Update failed. Please try again later.",
      ),
    );
    const retry = screen.getByRole("button", { name: "Install update" });
    expect((retry as HTMLButtonElement).disabled).toBe(false);
  });
});

describe("UpdateSettings: automatic checks", () => {
  it("reflects and updates the automatic check setting", async () => {
    const store = createStore();
    store.set(updateCheckEnabledAtom, false);
    renderSettings(store);

    const toggle = screen.getByRole("switch", {
      name: "Automatic checks",
    }) as HTMLInputElement;
    expect(toggle.checked).toBe(false);

    await userEvent.click(toggle);

    expect(toggle.checked).toBe(true);
    expect(store.get(updateCheckEnabledAtom)).toBe(true);
  });
});

describe("UpdateSettings: desktop tools", () => {
  it("hides the FFmpeg section outside the desktop app", () => {
    renderSettings();

    expect(screen.queryByText("Desktop tools")).toBeNull();
    expect(getFfmpegStatus).not.toHaveBeenCalled();
  });

  it("describes a system FFmpeg install and a downloaded copy", async () => {
    vi.mocked(canManageFfmpeg).mockReturnValue(true);
    vi.mocked(getFfmpegStatus).mockResolvedValueOnce({
      ffmpegPath: "/usr/bin/ffmpeg",
      ffprobePath: "/usr/bin/ffprobe",
      downloaded: false,
    });
    renderSettings();

    expect(
      await screen.findByText("Using system FFmpeg: /usr/bin/ffmpeg"),
    ).toBeTruthy();

    vi.mocked(getFfmpegStatus).mockResolvedValueOnce({
      ffmpegPath: "/app/ffmpeg",
      ffprobePath: "/app/ffprobe",
      downloaded: true,
    });
    await userEvent.click(screen.getByRole("button", { name: "Check" }));

    expect(
      await screen.findByText("Downloaded in the app folder: /app/ffmpeg"),
    ).toBeTruthy();
  });

  it("explains that FFmpeg is missing when nothing is found", async () => {
    vi.mocked(canManageFfmpeg).mockReturnValue(true);
    renderSettings();

    expect(
      await screen.findByText(
        "FFmpeg not found. Download it to detect keyframes from video.",
      ),
    ).toBeTruthy();
  });

  it("notifies when the FFmpeg status check fails", async () => {
    vi.mocked(canManageFfmpeg).mockReturnValue(true);
    vi.mocked(getFfmpegStatus).mockRejectedValueOnce(new Error("boom"));
    renderSettings();

    await waitFor(() =>
      expect(notify).toHaveBeenCalledWith(
        "Could not check FFmpeg: Error: boom",
      ),
    );
  });

  it("downloads FFmpeg, shows progress, and reports the new status", async () => {
    vi.mocked(canManageFfmpeg).mockReturnValue(true);
    let finish!: () => void;
    let report!: (progress: FfmpegProgress) => void;
    vi.mocked(downloadFfmpeg).mockImplementation(
      (onProgress) =>
        new Promise((resolve) => {
          report = onProgress;
          finish = () =>
            resolve({
              ffmpegPath: "/app/ffmpeg",
              ffprobePath: "/app/ffprobe",
              downloaded: true,
            });
        }),
    );
    renderSettings();
    await screen.findByText(
      "FFmpeg not found. Download it to detect keyframes from video.",
    );

    await userEvent.click(screen.getByRole("button", { name: "Download" }));
    expect(
      await screen.findByLabelText("FFmpeg download progress"),
    ).toBeTruthy();

    report({ stage: "downloading", downloadedBytes: 50, totalBytes: 100 });
    report({ stage: "done", downloadedBytes: 100, totalBytes: 100 });
    finish();

    expect(
      await screen.findByText("Downloaded in the app folder: /app/ffmpeg"),
    ).toBeTruthy();
    expect(notify).toHaveBeenCalledWith("FFmpeg downloaded.");
    await waitFor(() =>
      expect(screen.queryByLabelText("FFmpeg download progress")).toBeNull(),
    );
  });

  it("notifies when the FFmpeg download fails and hides the progress bar", async () => {
    vi.mocked(canManageFfmpeg).mockReturnValue(true);
    vi.mocked(downloadFfmpeg).mockRejectedValueOnce(new Error("offline"));
    renderSettings();
    await screen.findByText(
      "FFmpeg not found. Download it to detect keyframes from video.",
    );

    await userEvent.click(screen.getByRole("button", { name: "Download" }));

    await waitFor(() =>
      expect(notify).toHaveBeenCalledWith(
        "FFmpeg download failed: Error: offline",
      ),
    );
    expect(screen.queryByLabelText("FFmpeg download progress")).toBeNull();
    expect(
      screen.getByText(
        "FFmpeg not found. Download it to detect keyframes from video.",
      ),
    ).toBeTruthy();
  });
});
