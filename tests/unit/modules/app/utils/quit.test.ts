import { beforeEach, describe, expect, it, vi } from "vitest";

const tauri = vi.hoisted(() => ({ isTauri: vi.fn(() => false) }));
const dialog = vi.hoisted(() => ({ ask: vi.fn() }));
const process = vi.hoisted(() => ({ exit: vi.fn() }));

vi.mock("@tauri-apps/api/core", () => ({ isTauri: tauri.isTauri }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ ask: dialog.ask }));
vi.mock("@tauri-apps/plugin-process", () => ({ exit: process.exit }));

import { isDesktopApp, quitApp } from "@/modules/app/utils/quit";

describe("quitApp", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("quits without asking when there are no unsaved changes", async () => {
    await quitApp({ dirty: false });
    expect(dialog.ask).not.toHaveBeenCalled();
    expect(process.exit).toHaveBeenCalledWith(0);
  });

  it("stays open when the user cancels the unsaved-changes prompt", async () => {
    dialog.ask.mockResolvedValue(false);
    await quitApp({ dirty: true });
    expect(process.exit).not.toHaveBeenCalled();
  });

  it("quits after the user confirms discarding unsaved changes", async () => {
    dialog.ask.mockResolvedValue(true);
    await quitApp({ dirty: true });
    expect(dialog.ask).toHaveBeenCalledOnce();
    expect(process.exit).toHaveBeenCalledWith(0);
  });
});

describe("isDesktopApp", () => {
  const desktopAgent = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)";

  beforeEach(() => {
    vi.stubGlobal("navigator", { userAgent: desktopAgent });
  });

  it("is true inside the desktop shell", () => {
    tauri.isTauri.mockReturnValue(true);
    expect(isDesktopApp()).toBe(true);
  });

  it("is false in the browser", () => {
    tauri.isTauri.mockReturnValue(false);
    expect(isDesktopApp()).toBe(false);
  });

  it("is false on mobile shells", () => {
    tauri.isTauri.mockReturnValue(true);
    vi.stubGlobal("navigator", {
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)",
    });
    expect(isDesktopApp()).toBe(false);
  });
});
