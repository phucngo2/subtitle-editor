import { useSetAtom } from "jotai";
import { useEffect, useRef } from "react";
import { useSaveDocument } from "../../../hooks/useSaveDocument";
import { dialogAtom } from "../../../state/ui";
import { redoAtom, undoAtom } from "../../../state/script";
import { notify } from "../../../utils/notify";
import { MEDIA_ACCEPT, pickFile } from "../../../utils/pickFile";
import type { MediaPlayback } from "./useMediaPlayback";
import type { SubtitleEditing } from "./useSubtitleEditing";
import type { Timeline } from "./useTimeline";

const isEditableTarget = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLElement)) return false;
  // Dialogs own their keyboard shortcuts, so editor shortcuts stay off while one is focused.
  if (target.closest('[role="dialog"]')) return true;
  return (
    target.isContentEditable ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)
  );
};

type UseEditorShortcutsArgs = {
  media: MediaPlayback;
  editing: SubtitleEditing;
  timeline: Timeline;
};

/** Registers Aegisub-style editor keyboard shortcuts. */
export const useEditorShortcuts = ({
  media,
  editing,
  timeline,
}: UseEditorShortcutsArgs) => {
  const undo = useSetAtom(undoAtom);
  const redo = useSetAtom(redoAtom);
  const setDialog = useSetAtom(dialogAtom);
  const { save, saveAs } = useSaveDocument(notify);

  // Keyboard shortcuts follow Aegisub's defaults where this editor has the feature. They apply only when
  // focus is not in a text field, so native text editing still works there.
  // The handler reads the latest state through a ref, so one window listener serves every render.
  const onKeyDown = (e: KeyboardEvent) => {
    // Save is handled before the text-field check so it also works while a subtitle is being edited.
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
      e.preventDefault();
      if (e.shiftKey) void saveAs();
      else void save();
      return;
    }
    if (isEditableTarget(e.target)) return;
    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();

    if (e.key === " " && e.shiftKey && !e.altKey && !mod) {
      e.preventDefault();
      editing.playSelection();
      return;
    }
    if (!mod) {
      if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
        e.preventDefault();
        editing.stepSelection(e.key === "ArrowUp" ? -1 : 1);
      } else if (
        !e.altKey &&
        !e.shiftKey &&
        (e.key === "ArrowLeft" || e.key === "ArrowRight")
      ) {
        e.preventDefault();
        media.stepFrameBy(e.key === "ArrowRight" ? 1 : -1);
      } else if (
        e.key === "Enter" &&
        !(e.target instanceof HTMLButtonElement)
      ) {
        e.preventDefault();
        editing.insertFollowingSubtitle();
      } else if (key === "s" && !e.altKey && !e.shiftKey) {
        e.preventDefault();
        editing.splitAtPlayhead();
      } else if (e.key === " " && !e.altKey && !e.shiftKey) {
        // A focused button would also click on Space, so drop focus first to toggle only once.
        if (e.target instanceof HTMLElement) e.target.blur();
        e.preventDefault();
        media.togglePlayback();
      }
      return;
    }

    // Keypad keys are matched by physical code so Ctrl+Numpad works regardless of NumLock.
    if (e.code === "Numpad8" || e.code === "Numpad2")
      editing.stepSelection(e.code === "Numpad8" ? -1 : 1);
    else if (e.code === "NumpadAdd") timeline.zoomBy(1.25);
    else if (e.code === "NumpadSubtract") timeline.zoomBy(1 / 1.25);
    else if (key === "z" && !e.shiftKey) undo();
    else if (key === "y" || (key === "z" && e.shiftKey)) redo();
    else if (key === "c") void editing.copySelection();
    else if (key === "x") void editing.cutSelection();
    else if (key === "v") void editing.pasteFromClipboard();
    else if (key === "a") editing.selectAll();
    else if (key === "d" && !e.shiftKey) editing.duplicateSelection();
    else if (key === "j") editing.joinSelection();
    else if (key === "f") setDialog("find");
    else if (key === "o" && !e.shiftKey)
      void pickFile(MEDIA_ACCEPT).then((file) => media.openMedia(file));
    else if (key === "1" && editing.activeItem)
      media.seek(editing.activeItem.start);
    else if (key === "2" && editing.activeItem)
      media.seek(editing.activeItem.end);
    // Cmd on macOS sends Backspace for the Delete key, so both keys are accepted with the modifier.
    else if (e.key === "Delete" || e.key === "Backspace")
      editing.deleteSelection();
    else return;
    e.preventDefault();
  };

  const handlerRef = useRef(onKeyDown);
  useEffect(() => {
    handlerRef.current = onKeyDown;
  });

  useEffect(() => {
    const listener = (e: KeyboardEvent) => handlerRef.current(e);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);
};
