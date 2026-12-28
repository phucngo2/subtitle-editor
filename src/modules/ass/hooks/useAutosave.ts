import { useStore } from "jotai";
import { useEffect } from "react";
import { isDirtyAtom, scriptAtom } from "@/modules/ass/state/script";
import {
  AUTOSAVE_INTERVAL_MS,
  clearAutosave,
  writeAutosave,
} from "@/modules/ass/utils/autosave";

/**
 * Saves unsaved work to local storage every few minutes, so a crash or closed tab can be recovered.
 * Once the work has been saved to the project, the autosave is removed.
 */
export const useAutosave = () => {
  const store = useStore();
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (store.get(isDirtyAtom)) writeAutosave(store.get(scriptAtom));
      else clearAutosave();
    }, AUTOSAVE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [store]);
};
