import { isTauri } from "@tauri-apps/api/core";
import { ask } from "@tauri-apps/plugin-dialog";

/** Deletes Cache Storage entries and unregisters service workers so the reload fetches everything again. */
const clearCaches = async (): Promise<void> => {
  if ("caches" in window) {
    for (const key of await caches.keys()) await caches.delete(key);
  }
  if ("serviceWorker" in navigator) {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(
      registrations.map((registration) => registration.unregister()),
    );
  }
};

/**
 * Reloads the app. A hard reload also clears cached files first.
 * The desktop WebView skips beforeunload, so it asks before discarding unsaved changes.
 * Browsers already show their own prompt in that case.
 */
export const reloadApp = async ({
  hard,
  dirty,
}: {
  hard: boolean;
  dirty: boolean;
}): Promise<void> => {
  if (dirty && isTauri()) {
    const discard = await ask("Reload without saving your changes?", {
      title: "Unsaved changes",
      kind: "warning",
      okLabel: "Reload",
      cancelLabel: "Cancel",
    });
    if (!discard) return;
  }
  if (hard) await clearCaches();
  window.location.reload();
};
