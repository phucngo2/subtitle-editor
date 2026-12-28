import { atom } from "jotai";
import { atomWithStorage } from "jotai/utils";
import packageJson from "../../../../package.json";
import { isNewerVersion } from "@/modules/update/utils/update";

/** When false, the app does not contact GitHub for a newer release. */
export const updateCheckEnabledAtom = atomWithStorage("app.updateCheck", false);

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
