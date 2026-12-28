import { invoke, isTauri } from "@tauri-apps/api/core";
import { relaunch } from "@tauri-apps/plugin-process";
import { check } from "@tauri-apps/plugin-updater";
import { MOCK_UPDATE_VERSION } from "@/modules/update/config/update";

export type AvailableUpdate = {
  version: string;
  /** Only desktop can install in-app. Mobile shows the version without an install action. */
  install?: () => Promise<void>;
};

/** Mobile webviews can't use the Tauri updater, so they fall back to the GitHub release notice. */
export const isMobileUserAgent = (userAgent: string) =>
  /Android|iPhone|iPad|iPod/i.test(userAgent);

/**
 * Finds a newer version for the current platform. Web never checks.
 * Desktop uses the Tauri updater, and mobile checks GitHub releases.
 * Any failure resolves to null so the app stays silent.
 */
export const checkForUpdate = async (): Promise<AvailableUpdate | null> => {
  if (import.meta.env.DEV && MOCK_UPDATE_VERSION) {
    return { version: MOCK_UPDATE_VERSION };
  }
  if (!isTauri()) return null;
  if (isMobileUserAgent(navigator.userAgent)) {
    const version = await fetchLatestVersion();
    return version ? { version } : null;
  }
  try {
    const update = await check();
    if (!update) return null;
    return {
      version: update.version,
      install: async () => {
        await update.downloadAndInstall();
        await relaunch();
      },
    };
  } catch {
    return null;
  }
};

/** Reads the numeric parts of a version such as "v1.2.3" or "1.2.3-beta". */
const parseVersion = (version: string) =>
  version
    .replace(/^v/i, "")
    .split("-")[0]
    .split(".")
    .map((part) => Number.parseInt(part, 10) || 0);

/** True when `latest` is a higher version than `current`. Compares numbers, so 1.10.0 is newer than 1.9.0. */
export const isNewerVersion = (latest: string, current: string) => {
  const a = parseVersion(latest);
  const b = parseVersion(current);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff > 0;
  }
  return false;
};

/** Returns the newest release version without the "v" prefix, via the Rust `fetch_latest_version` command (no webview CORS). Returns null when the repo is unset, on errors, or when no release exists. */
export const fetchLatestVersion = async (): Promise<string | null> => {
  try {
    return await invoke<string | null>("fetch_latest_version");
  } catch {
    return null;
  }
};
