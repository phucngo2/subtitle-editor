import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { invoke } from "@tauri-apps/api/core";
import { check } from "@tauri-apps/plugin-updater";
import { save } from "@tauri-apps/plugin-dialog";
import { writeTextFile } from "@tauri-apps/plugin-fs";
import { canExportMedia } from "@/modules/media/utils/exportMedia";
import {
  canManageFfmpeg,
  getHardwareDecoders,
} from "@/modules/media/utils/ffmpeg";
import { canDetectFrameTimes } from "@/modules/media/utils/frameTimes";
import { canDetectKeyframes } from "@/modules/media/utils/keyframeDetection";
import { saveTextFile } from "@/modules/ass/utils/fileExport";
import { checkForUpdate } from "@/modules/update/utils/update";

vi.mock("@tauri-apps/api/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tauri-apps/api/core")>()),
  invoke: vi.fn(),
}));
vi.mock("@tauri-apps/plugin-dialog", () => ({ save: vi.fn(), open: vi.fn() }));
vi.mock("@tauri-apps/plugin-fs", () => ({ writeTextFile: vi.fn() }));
vi.mock("@tauri-apps/plugin-updater", () => ({ check: vi.fn() }));
vi.mock("@tauri-apps/plugin-process", () => ({ relaunch: vi.fn() }));
vi.mock("@/modules/update/config/update", () => ({
  MOCK_UPDATE_VERSION: null,
}));

const DESKTOP_UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)";
const ANDROID_UA = "Mozilla/5.0 (Linux; Android 14; Pixel 8)";

const setUserAgent = (userAgent: string) =>
  Object.defineProperty(navigator, "userAgent", {
    value: userAgent,
    configurable: true,
  });

const tauriScope = globalThis as { isTauri?: boolean };

const runningInTauri = (userAgent = DESKTOP_UA) => {
  tauriScope.isTauri = true;
  setUserAgent(userAgent);
};

const runningInBrowser = () => {
  delete tauriScope.isTauri;
  setUserAgent(DESKTOP_UA);
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(invoke).mockResolvedValue(undefined);
});

afterEach(() => {
  delete tauriScope.isTauri;
  setUserAgent(DESKTOP_UA);
  vi.unstubAllGlobals();
});

describe("desktop-only features in a browser", () => {
  beforeEach(runningInBrowser);

  it("hides ffmpeg, snapshot and audio export, and frame or keyframe detection", () => {
    expect(canManageFfmpeg()).toBe(false);
    expect(canExportMedia()).toBe(false);
    expect(canDetectFrameTimes()).toBe(false);
    expect(canDetectKeyframes()).toBe(false);
  });

  it("reports no hardware decoders without calling the binary", async () => {
    await expect(getHardwareDecoders()).resolves.toEqual([]);
    expect(invoke).not.toHaveBeenCalled();
  });

  it("never checks for an update, even when the updater would succeed", async () => {
    vi.mocked(check).mockResolvedValue({ version: "9.9.9" } as never);

    await expect(checkForUpdate()).resolves.toBeNull();
    expect(check).not.toHaveBeenCalled();
    expect(invoke).not.toHaveBeenCalled();
  });

  it("downloads text through a link instead of the native save dialog", async () => {
    const createObjectURL = vi.fn(() => "blob:subtitles");
    const revokeObjectURL = vi.fn();
    vi.stubGlobal(
      "URL",
      Object.assign(URL, { createObjectURL, revokeObjectURL }),
    );
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    await expect(saveTextFile("notes.srt", "1\n", "srt")).resolves.toBe(true);

    expect(click).toHaveBeenCalledTimes(1);
    expect(save).not.toHaveBeenCalled();
    expect(writeTextFile).not.toHaveBeenCalled();
    click.mockRestore();
  });
});

describe("desktop features in the Tauri desktop app", () => {
  beforeEach(() => runningInTauri(DESKTOP_UA));

  it("enables ffmpeg, export and detection", () => {
    expect(canManageFfmpeg()).toBe(true);
    expect(canExportMedia()).toBe(true);
    expect(canDetectFrameTimes()).toBe(true);
    expect(canDetectKeyframes()).toBe(true);
  });

  it("uses the Tauri updater on desktop", async () => {
    vi.mocked(check).mockResolvedValue({ version: "2.0.0" } as never);

    await expect(checkForUpdate()).resolves.toMatchObject({ version: "2.0.0" });
    expect(check).toHaveBeenCalledTimes(1);
  });

  it("saves text through the native dialog and writes the chosen path", async () => {
    vi.mocked(save).mockResolvedValue("/out/notes.srt");

    await expect(saveTextFile("notes.srt", "1\n", "srt")).resolves.toBe(true);

    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ defaultPath: "notes.srt" }),
    );
    expect(writeTextFile).toHaveBeenCalledWith("/out/notes.srt", "1\n");
  });
});

describe("mobile webview inside Tauri", () => {
  beforeEach(() => runningInTauri(ANDROID_UA));

  it("uses the GitHub release notice path, not the desktop updater", async () => {
    vi.mocked(invoke).mockResolvedValue("3.1.0");

    await expect(checkForUpdate()).resolves.toEqual({ version: "3.1.0" });
    expect(invoke).toHaveBeenCalledWith("fetch_latest_version");
    expect(check).not.toHaveBeenCalled();
  });

  it("stays silent when the mobile version check fails", async () => {
    vi.mocked(invoke).mockRejectedValue(new Error("offline"));

    await expect(checkForUpdate()).resolves.toBeNull();
  });
});
