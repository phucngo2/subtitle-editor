import { atom } from "jotai";
import packageJson from "../../package.json";
import { isNewerVersion } from "../utils/update";

/** Newest published release version, or null until the check succeeds. */
export const latestVersionAtom = atom<string | null>(null);

/** In-app install action for a desktop update. Null on mobile and web. */
export const updateInstallAtom = atom<{ install: () => Promise<void> } | null>(
  null,
);

/** True when a release newer than the running app is published. */
export const updateAvailableAtom = atom((get) => {
  const latest = get(latestVersionAtom);
  return latest !== null && isNewerVersion(latest, packageJson.version);
});
