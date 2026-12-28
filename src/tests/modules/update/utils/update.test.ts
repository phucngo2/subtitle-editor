import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  checkForUpdate,
  fetchLatestVersion,
  isMobileUserAgent,
  isNewerVersion,
} from "@/modules/update/utils/update";

const tauri = vi.hoisted(() => ({
  isTauri: vi.fn(() => true),
  invoke: vi.fn(),
  check: vi.fn(),
}));

vi.mock("@tauri-apps/api/core", () => ({
  isTauri: tauri.isTauri,
  invoke: tauri.invoke,
}));
vi.mock("@tauri-apps/plugin-updater", () => ({ check: tauri.check }));
vi.mock("@tauri-apps/plugin-process", () => ({ relaunch: vi.fn() }));

describe("isMobileUserAgent", () => {
  it("detects Android and iOS but not desktop", () => {
    expect(isMobileUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)")).toBe(
      true,
    );
    expect(isMobileUserAgent("Mozilla/5.0 (Linux; Android 14)")).toBe(true);
    expect(isMobileUserAgent("Mozilla/5.0 (Macintosh; Intel Mac OS X)")).toBe(
      false,
    );
  });
});

describe("checkForUpdate", () => {
  beforeEach(() => {
    vi.stubEnv("DEV", false);
    tauri.isTauri.mockReturnValue(true);
    tauri.check.mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("does nothing on web", async () => {
    tauri.isTauri.mockReturnValue(false);
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await checkForUpdate()).toBeNull();
    expect(tauri.check).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns an install action from the Tauri updater on desktop", async () => {
    const downloadAndInstall = vi.fn(async () => {});
    tauri.check.mockResolvedValue({ version: "0.2.0", downloadAndInstall });
    const update = await checkForUpdate();
    expect(update?.version).toBe("0.2.0");
    await update?.install?.();
    expect(downloadAndInstall).toHaveBeenCalledOnce();
  });

  it("stays silent when the desktop check fails", async () => {
    tauri.check.mockRejectedValue(new Error("offline"));
    expect(await checkForUpdate()).toBeNull();
  });
});

describe("isNewerVersion", () => {
  it("compares numeric parts so 1.10.0 is newer than 1.9.0", () => {
    expect(isNewerVersion("1.10.0", "1.9.0")).toBe(true);
    expect(isNewerVersion("0.2.0", "0.1.9")).toBe(true);
  });

  it("ignores a leading v and treats missing parts as zero", () => {
    expect(isNewerVersion("v1.0.1", "1.0.0")).toBe(true);
    expect(isNewerVersion("1.0", "1.0.0")).toBe(false);
  });

  it("is false for equal or older versions", () => {
    expect(isNewerVersion("0.1.0", "0.1.0")).toBe(false);
    expect(isNewerVersion("0.1.0", "0.2.0")).toBe(false);
  });
});

describe("fetchLatestVersion", () => {
  beforeEach(() => {
    tauri.invoke.mockReset();
  });

  it("returns the version from the Rust command", async () => {
    tauri.invoke.mockResolvedValue("0.3.0");
    expect(await fetchLatestVersion()).toBe("0.3.0");
    expect(tauri.invoke).toHaveBeenCalledWith("fetch_latest_version");
  });

  it("returns null when the command fails", async () => {
    tauri.invoke.mockRejectedValue(new Error("offline"));
    expect(await fetchLatestVersion()).toBeNull();
  });
});
