import { isTauri } from "@tauri-apps/api/core";
import { save } from "@tauri-apps/plugin-dialog";
import { writeTextFile } from "@tauri-apps/plugin-fs";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { assFileAtom } from "../state/assFile";
import { saveProjectAtom, scriptAtom } from "../state/script";
import { serializeAss } from "../utils/ass/ass";
import {
  type AssFileTarget,
  clearFileTarget,
  loadFileTarget,
  storeFileTarget,
  targetName,
} from "../utils/ass/fileTargetStorage";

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

const ASS_FILE_TYPES = [
  { description: "ASS subtitles", accept: { "text/x-ass": [".ass"] } },
];

const ASS_FILTERS = [{ name: "ASS subtitles", extensions: ["ass"] }];

const isAbortError = (error: unknown) =>
  error instanceof DOMException && error.name === "AbortError";

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

const pickerOf = () =>
  (window as Window & { showSaveFilePicker?: SaveFilePicker })
    .showSaveFilePicker;

/** Tauri always has a native save dialog, including on Android and iOS. */
const canPick = () => isTauri() || pickerOf() !== undefined;

/** Opens the platform's save dialog. Returns null when the user cancels. */
const pickTarget = async (): Promise<AssFileTarget | null> => {
  if (isTauri()) {
    const path = await save({
      defaultPath: "subtitles.ass",
      filters: ASS_FILTERS,
    });
    return path ? { kind: "path", path } : null;
  }
  const pickSaveFile = pickerOf();
  if (!pickSaveFile) return null;
  const handle = await pickSaveFile({
    suggestedName: "subtitles.ass",
    types: ASS_FILE_TYPES,
  });
  return { kind: "handle", handle };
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

const downloadFile = (content: string) => {
  const url = URL.createObjectURL(new Blob([content], { type: "text/x-ass" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "subtitles.ass";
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

  // The file outcome is kept even when browser storage fails, so the success message is not hidden.
  const report = (message: string) => {
    onStatus(
      saveProjectState()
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
    const content = serializeAss(script);
    if (!canPick()) {
      downloadFile(content);
      report("Downloaded subtitles.ass");
      return;
    }
    try {
      const target = await pickTarget();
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
      await writeTarget(target, serializeAss(script));
      report(`Saved ${targetName(target)} (${script.events.length} subtitles)`);
    } catch (error) {
      // The file may have been moved or its permission revoked, so the next Save asks for a file again.
      unlinkTarget();
      onStatus(`Save failed: ${errorText(error)}`);
    }
  };

  return { save, saveAs, unlinkTarget };
};
