import { useAtomValue, useStore } from "jotai";
import { useEffect } from "react";
import { isDirtyAtom, scriptAtom } from "@/modules/ass/state/script";
import {
  autosaveEnabledAtom,
  autosaveIntervalAtom,
} from "@/modules/settings/state/preferences";
import { notify } from "@/helpers/notify";
import { clearAutosave, writeAutosave } from "@/modules/ass/utils/autosave";

/**
 * Saves unsaved work to local storage every few minutes, so a crash or closed tab can be recovered.
 * Once the work has been saved to the project, the autosave is removed.
 */
export const useAutosave = () => {
  const store = useStore();
  const enabled = useAtomValue(autosaveEnabledAtom);
  const interval = useAtomValue(autosaveIntervalAtom);
  useEffect(() => {
    if (!enabled) return;
    const timer = window.setInterval(() => {
      if (store.get(isDirtyAtom)) {
        if (!writeAutosave(store.get(scriptAtom))) {
          notify("Autosave failed. Save your work to a file.");
        }
      } else clearAutosave();
    }, interval * 1000);
    return () => window.clearInterval(timer);
  }, [store, enabled, interval]);
};
