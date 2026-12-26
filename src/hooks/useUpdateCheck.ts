import { useSetAtom } from "jotai";
import { useEffect } from "react";
import { latestVersionAtom, updateInstallAtom } from "../state/update";
import { checkForUpdate } from "../utils/update";

/** Checks for a newer release once when the app starts. Web skips the check and failures are ignored. */
export const useUpdateCheck = () => {
  const setLatestVersion = useSetAtom(latestVersionAtom);
  const setInstall = useSetAtom(updateInstallAtom);

  useEffect(() => {
    // TEMP MOCK for UI testing: remove this block to restore the real check.
    // if (import.meta.env.DEV) {
    //   setLatestVersion("9.9.9");
    //   return;
    // }
    const controller = new AbortController();
    checkForUpdate().then((update) => {
      if (controller.signal.aborted) return;
      setLatestVersion(update?.version ?? null);
      setInstall(update?.install ? { install: update.install } : null);
    });
    return () => controller.abort();
  }, [setLatestVersion, setInstall]);
};
