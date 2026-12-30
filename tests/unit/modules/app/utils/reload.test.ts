import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const tauri = vi.hoisted(() => ({ isTauri: vi.fn(() => false) }));
const dialog = vi.hoisted(() => ({ ask: vi.fn() }));

vi.mock("@tauri-apps/api/core", () => ({ isTauri: tauri.isTauri }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ ask: dialog.ask }));

import { reloadApp } from "@/modules/app/utils/reload";

describe("reloadApp", () => {
  const reload = vi.fn();
  const unregister = vi.fn(() => Promise.resolve(true));
  const cacheDelete = vi.fn(() => Promise.resolve(true));

  beforeEach(() => {
    vi.stubGlobal("location", { reload });
    vi.stubGlobal("caches", {
      keys: () => Promise.resolve(["app-v1", "app-v2"]),
      delete: cacheDelete,
    });
    vi.stubGlobal("navigator", {
      serviceWorker: {
        getRegistrations: () => Promise.resolve([{ unregister }]),
      },
    });
    tauri.isTauri.mockReturnValue(false);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("reloads without clearing caches on a normal reload", async () => {
    await reloadApp({ hard: false, dirty: false });
    expect(reload).toHaveBeenCalledOnce();
    expect(cacheDelete).not.toHaveBeenCalled();
  });

  it("clears caches and service workers on a hard reload", async () => {
    await reloadApp({ hard: true, dirty: false });
    expect(cacheDelete).toHaveBeenCalledTimes(2);
    expect(unregister).toHaveBeenCalledOnce();
    expect(reload).toHaveBeenCalledOnce();
  });

  it("asks before discarding unsaved changes in the desktop app", async () => {
    tauri.isTauri.mockReturnValue(true);
    dialog.ask.mockResolvedValue(false);
    await reloadApp({ hard: false, dirty: true });
    expect(dialog.ask).toHaveBeenCalledOnce();
    expect(reload).not.toHaveBeenCalled();
  });

  it("reloads after the user confirms discarding unsaved changes", async () => {
    tauri.isTauri.mockReturnValue(true);
    dialog.ask.mockResolvedValue(true);
    await reloadApp({ hard: false, dirty: true });
    expect(reload).toHaveBeenCalledOnce();
  });

  it("does not prompt in the browser, where beforeunload already warns", async () => {
    await reloadApp({ hard: false, dirty: true });
    expect(dialog.ask).not.toHaveBeenCalled();
    expect(reload).toHaveBeenCalledOnce();
  });
});
