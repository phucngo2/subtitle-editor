import { useAtomValue, useSetAtom } from "jotai";
import { useEffect } from "react";
import {
  latestVersionAtom,
  updateCheckEnabledAtom,
  updateInstallAtom,
} from "@/modules/update/state/update";
import { checkForUpdate } from "@/modules/update/utils/update";

/** Checks for a newer release once when the app starts, unless the user turned checks off. Web skips the check and failures are ignored. */
export const useUpdateCheck = () => {
  const enabled = useAtomValue(updateCheckEnabledAtom);
  const setLatestVersion = useSetAtom(latestVersionAtom);
  const setInstall = useSetAtom(updateInstallAtom);

  useEffect(() => {
    if (!enabled) {
      setLatestVersion(null);
      setInstall(null);
      return;
    }
    const controller = new AbortController();
    checkForUpdate().then((update) => {
      if (controller.signal.aborted) return;
      setLatestVersion(update?.version ?? null);
      setInstall(update?.install ? { install: update.install } : null);
    });
    return () => controller.abort();
  }, [enabled, setLatestVersion, setInstall]);
};
