import { isTauri } from "@tauri-apps/api/core";
import { ask } from "@tauri-apps/plugin-dialog";

/** Asks the user to confirm. Tauri uses its native dialog; browsers use `window.confirm`. */
export const confirmAction = (
  message: string,
  title: string,
): Promise<boolean> =>
  isTauri()
    ? ask(message, {
        title,
        kind: "warning",
        okLabel: "Delete",
        cancelLabel: "Cancel",
      })
    : Promise.resolve(window.confirm(message));
