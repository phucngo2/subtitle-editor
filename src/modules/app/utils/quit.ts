import { isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { ask } from "@tauri-apps/plugin-dialog";
import { exit } from "@tauri-apps/plugin-process";
import { isMobileUserAgent } from "@/modules/update/utils/update";

/** Emitted by the native Quit menu item. Must match QUIT_REQUEST_EVENT in src-tauri/src/menu.rs. */
export const QUIT_REQUEST_EVENT = "app://quit-requested";

/** Runs the handler when the native Quit menu item is chosen. Resolves to an unlisten function. */
export const listenForQuitRequests = (onQuit: () => void) =>
  listen(QUIT_REQUEST_EVENT, () => onQuit());

/** Desktop only. Mobile and web have no app quit, so the browser keeps its own shortcut. */
export const isDesktopApp = (): boolean =>
  isTauri() && !isMobileUserAgent(navigator.userAgent);

/**
 * Quits the desktop app. Native Quit skips the window close check, so this asks before discarding unsaved changes.
 */
export const quitApp = async ({ dirty }: { dirty: boolean }): Promise<void> => {
  if (dirty) {
    const discard = await ask("Quit without saving your changes?", {
      title: "Unsaved changes",
      kind: "warning",
      okLabel: "Quit",
      cancelLabel: "Cancel",
    });
    if (!discard) return;
  }
  await exit(0);
};
