import { isTauri } from "@tauri-apps/api/core";
import { ask, save } from "@tauri-apps/plugin-dialog";
import { exists, writeTextFile } from "@tauri-apps/plugin-fs";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { assFileAtom } from "@/modules/ass/state/assFile";
import { saveProjectAtom, scriptAtom } from "@/modules/ass/state/script";
import { serializeAss } from "@/modules/ass/utils/ass";
import {
  encodeAssText,
  exportFileName,
  joinExportPath,
} from "@/modules/ass/utils/exportOptions";
import { loadedMediaFileAtom } from "@/modules/media/state/media";
import {
  exportBomAtom,
  exportConfirmOverwriteAtom,
  exportFileNamePatternAtom,
  exportFolderAtom,
  exportLineEndingAtom,
} from "@/modules/settings/state/preferences";
import {
  type AssFileTarget,
  clearFileTarget,
  loadFileTarget,
  storeFileTarget,
  targetName,
} from "@/modules/ass/utils/fileTargetStorage";
import { ASS_FILE_TYPES, ASS_FILTERS } from "@/modules/ass/config/fileTypes";
import { errorText, isAbortError } from "@/utils/errors";

/** The File System Access save picker. Browsers without it, such as Firefox, fall back to a download. */
type SaveFilePicker = (options: {
  suggestedName: string;
  types: { description: string; accept: Record<string, string[]> }[];
}) => Promise<FileSystemFileHandle>;

/** Browsers can revoke or re-prompt write permission on a stored handle. These methods are missing from the TypeScript DOM types. */
type PermissionedHandle = FileSystemFileHandle & {
  queryPermission?: (descriptor: {
    mode: "readwrite";
  }) => Promise<PermissionState>;
  requestPermission?: (descriptor: {
    mode: "readwrite";
  }) => Promise<PermissionState>;
};

const pickerOf = () =>
  (window as Window & { showSaveFilePicker?: SaveFilePicker })
    .showSaveFilePicker;

/** Tauri always has a native save dialog, including on Android and iOS. */
const canPick = () => isTauri() || pickerOf() !== undefined;

/** Opens the platform's save dialog. Returns null when the user cancels. */
const pickTarget = async (
  name: string,
  folder: string,
): Promise<AssFileTarget | null> => {
  if (isTauri()) {
    const path = await save({
      defaultPath: joinExportPath(folder, name),
      filters: ASS_FILTERS,
    });
    return path ? { kind: "path", path } : null;
  }
  const pickSaveFile = pickerOf();
  if (!pickSaveFile) return null;
  const handle = await pickSaveFile({
    suggestedName: name,
    types: ASS_FILE_TYPES,
  });
  return { kind: "handle", handle };
};

/**
 * Asks before Save overwrites the linked file. Desktop uses an in-app dialog, because Save skips the
 * system picker that would otherwise ask. Browsers use `window.confirm`. Save As is not checked here:
 * the system picker already asks, and the app cannot turn that prompt off.
 */
const confirmReplace = async (target: AssFileTarget): Promise<boolean> => {
  const message = `${targetName(target)} already exists. Replace it?`;
  if (target.kind === "path") {
    if (!(await exists(target.path))) return true;
    return ask(message, {
      title: "Replace file?",
      kind: "warning",
      okLabel: "Replace",
      cancelLabel: "Cancel",
    });
  }
  return window.confirm(message);
};

const writeTarget = async (target: AssFileTarget, content: string) => {
  if (target.kind === "path") {
    await writeTextFile(target.path, content);
    return;
  }
  const writable = await target.handle.createWritable();
  await writable.write(content);
  await writable.close();
};

/** A stored handle needs write permission again after a reload. Requesting it needs the user's click, which Save provides. */
const hasWritePermission = async (target: AssFileTarget) => {
  if (target.kind === "path") return true;
  const handle = target.handle as PermissionedHandle;
  if (!handle.queryPermission) return true;
  if ((await handle.queryPermission({ mode: "readwrite" })) === "granted")
    return true;
  return (
    (await handle.requestPermission?.({ mode: "readwrite" })) === "granted"
  );
};

const downloadFile = (content: string, name: string) => {
  const url = URL.createObjectURL(new Blob([content], { type: "text/x-ass" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
};

/**
 * Save writes the project and the linked `.ass` file. Save As picks a new `.ass` file and links it.
 * Both also store the project in browser storage, which clears the unsaved-changes indicator.
 * The link is stored in IndexedDB, so the first Save after a reload restores it.
 */
export const useSaveDocument = (onStatus: (message: string) => void) => {
  const script = useAtomValue(scriptAtom);
  const saveProjectState = useSetAtom(saveProjectAtom);
  const [fileTarget, setFileTarget] = useAtom(assFileAtom);
  const media = useAtomValue(loadedMediaFileAtom);
  const folder = useAtomValue(exportFolderAtom);
  const pattern = useAtomValue(exportFileNamePatternAtom);
  const bom = useAtomValue(exportBomAtom);
  const lineEnding = useAtomValue(exportLineEndingAtom);
  const confirmOverwrite = useAtomValue(exportConfirmOverwriteAtom);
  const fileName = exportFileName(pattern, media?.name ?? null);
  const serialize = () =>
    encodeAssText(serializeAss(script), { bom, lineEnding });

  // The file outcome is kept even when browser storage fails, so the success message is not hidden.
  // The project is stored as the script that was written, so edits made during the write stay unsaved.
  const report = (message: string) => {
    onStatus(
      saveProjectState(script)
        ? message
        : `${message}, but the project could not be stored in browser storage`,
    );
  };

  const linkTarget = (target: AssFileTarget) => {
    setFileTarget(target);
    void storeFileTarget(target);
  };

  const unlinkTarget = () => {
    setFileTarget(null);
    void clearFileTarget();
  };

  const saveAs = async () => {
    const content = serialize();
    if (!canPick()) {
      downloadFile(content, fileName);
      report(`Downloaded ${fileName}`);
      return;
    }
    try {
      const target = await pickTarget(fileName, folder);
      if (!target) return;
      await writeTarget(target, content);
      linkTarget(target);
      report(`Saved ${targetName(target)} (${script.events.length} subtitles)`);
    } catch (error) {
      if (isAbortError(error)) return;
      onStatus(`Save As failed: ${errorText(error)}`);
    }
  };

  const save = async () => {
    const target = fileTarget ?? (await loadFileTarget());
    if (!target) {
      // With no linked file, Save asks where to save, or stores only the project where no picker is available.
      if (canPick()) return saveAs();
      onStatus(
        saveProjectState()
          ? "Project saved. Use Save As to download .ass"
          : "Save failed: browser storage is full or unavailable",
      );
      return;
    }
    if (!fileTarget) setFileTarget(target);
    try {
      if (!(await hasWritePermission(target))) return saveAs();
      if (confirmOverwrite && !(await confirmReplace(target))) return;
      await writeTarget(target, serialize());
      report(`Saved ${targetName(target)} (${script.events.length} subtitles)`);
    } catch (error) {
      // The file may have been moved or its permission revoked, so the next Save asks for a file again.
      unlinkTarget();
      onStatus(`Save failed: ${errorText(error)}`);
    }
  };

  return { save, saveAs, unlinkTarget };
};
