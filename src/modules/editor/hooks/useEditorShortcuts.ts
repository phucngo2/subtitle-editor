import { useAtomValue, useSetAtom } from "jotai";
import { useEffect, useRef } from "react";
import {
  GLOBAL_HOTKEYS,
  type HotkeyId,
} from "@/modules/hotkeys/config/hotkeys";
import { useSaveDocument } from "@/modules/ass/hooks/useSaveDocument";
import { frameRateAtom } from "@/modules/timeline/state/frameRate";
import { frameTimesAtom } from "@/modules/media/state/frameTimes";
import {
  karaokeModeAtom,
  showKaraokeControlsAtom,
} from "@/modules/karaoke/state/karaoke";
import { hotkeyBindingsAtom } from "@/modules/hotkeys/state/hotkeys";
import { getPlayheadMs } from "@/modules/timeline/state/playhead";
import {
  isDirtyAtom,
  newScriptAtom,
  redoAtom,
  undoAtom,
} from "@/modules/ass/state/script";
import { reloadApp } from "@/modules/app/utils/reload";
import { isDesktopApp, quitApp } from "@/modules/app/utils/quit";
import { dialogAtom } from "@/state/ui";
import { findBoundary } from "@/modules/subtitles/utils/subtitles";
import {
  MIN_SUBTITLE_MS,
  snapToFrame,
} from "@/modules/timeline/utils/timeline";
import {
  eventToBinding,
  findActionForBinding,
} from "@/modules/hotkeys/utils/hotkeys";
import { notify } from "@/helpers/notify";
import { MEDIA_ACCEPT, pickFile } from "@/modules/ass/utils/pickFile";
import type { KaraokeTap } from "@/modules/karaoke/hooks/useKaraokeTap";
import type { MediaPlayback } from "@/modules/media/hooks/useMediaPlayback";
import type { SubtitleEditing } from "./useSubtitleEditing";
import type { Timeline } from "@/modules/timeline/hooks/useTimeline";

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
  tap: KaraokeTap;
};

/** Tap-timing keys only act while a session runs, so they stay free for normal editing otherwise. */
const TAP_HOTKEYS: ReadonlySet<HotkeyId> = new Set<HotkeyId>([
  "karaoke.tapMark",
  "karaoke.tapUndo",
]);

/** How far Alt+Left and Alt+Right move the playhead. */
const JUMP_MS = 5000;

/** Runs the editor keyboard shortcuts defined in the hotkey registry. Bindings can be remapped in Settings. */
export const useEditorShortcuts = ({
  media,
  editing,
  timeline,
  tap,
}: UseEditorShortcutsArgs) => {
  const undo = useSetAtom(undoAtom);
  const redo = useSetAtom(redoAtom);
  const newScript = useSetAtom(newScriptAtom);
  const setDialog = useSetAtom(dialogAtom);
  const setKaraokeMode = useSetAtom(karaokeModeAtom);
  const showKaraokeControls = useAtomValue(showKaraokeControlsAtom);
  const frameRate = useAtomValue(frameRateAtom);
  const frameTimes = useAtomValue(frameTimesAtom);
  const bindings = useAtomValue(hotkeyBindingsAtom);
  const isDirty = useAtomValue(isDirtyAtom);
  const { save, saveAs, unlinkTarget } = useSaveDocument(notify);

  const seekToBoundary = (direction: 1 | -1) => {
    const ms = findBoundary(editing.events, getPlayheadMs(), direction);
    if (ms !== null) media.seek(ms);
  };

  const actions: Partial<Record<HotkeyId, () => void>> = {
    "file.new": () => {
      newScript();
      unlinkTarget();
    },
    "file.open": () =>
      void pickFile(MEDIA_ACCEPT).then((file) => media.openMedia(file)),
    "file.save": () => void save(),
    "file.saveAs": () => void saveAs(),
    "edit.undo": () => undo(),
    "edit.redo": () => redo(),
    "edit.cut": () => void editing.cutSelection(),
    "edit.copy": () => void editing.copySelection(),
    "edit.paste": () => void editing.pasteFromClipboard(),
    "edit.pasteOver": () => void editing.pasteOverSelection(),
    "edit.selectAll": () => editing.selectAll(),
    "edit.delete": () => void editing.deleteSelection(),
    "edit.duplicate": () => editing.duplicateSelection(),
    "edit.duplicateBackward": () => editing.duplicateSelectionBackward(),
    "edit.join": () => editing.joinSelection(),
    "edit.find": () => setDialog("find"),
    "nav.goTo": () => setDialog("goTo"),
    "karaoke.tapMark": () => tap.mark(),
    "karaoke.tapUndo": () => tap.undo(),
    "view.karaokeMode": () => {
      if (showKaraokeControls) setKaraokeMode((value) => !value);
    },
    "edit.timeShift": () => setDialog("shift"),
    "edit.leadIn": () => setDialog("lead"),
    "edit.leadOut": () => setDialog("lead"),
    "subtitle.insertFollowing": () => editing.insertFollowingSubtitle(),
    "subtitle.insertBefore": () => editing.insertPrecedingSubtitle(),
    "subtitle.split": () => editing.splitAtPlayhead(),
    "subtitle.setStart": () => {
      const item = editing.activeItem;
      if (!item) return;
      const start = snapToFrame(getPlayheadMs(), frameRate, frameTimes);
      // Moves the end along when the playhead passes it, keeping the subtitle at least MIN_SUBTITLE_MS long.
      editing.patchActive({
        start,
        end: Math.max(item.end, start + MIN_SUBTITLE_MS),
      });
    },
    "subtitle.setEnd": () => {
      const item = editing.activeItem;
      if (!item) return;
      const end = snapToFrame(getPlayheadMs(), frameRate, frameTimes);
      // Keeps the subtitle at least MIN_SUBTITLE_MS long when the playhead is before its start.
      editing.patchActive({
        end: Math.max(end, item.start + MIN_SUBTITLE_MS),
      });
    },
    "subtitle.swap": () => editing.swapSelection(),
    "subtitle.toggleComment": () => editing.toggleCommentSelection(),
    "subtitle.startFrameBack": () => editing.nudgeActiveFrame("start", -1),
    "subtitle.startFrameForward": () => editing.nudgeActiveFrame("start", 1),
    "subtitle.endFrameBack": () => editing.nudgeActiveFrame("end", -1),
    "subtitle.endFrameForward": () => editing.nudgeActiveFrame("end", 1),
    "subtitle.moveUp": () => editing.stepSelection(-1),
    "subtitle.moveDown": () => editing.stepSelection(1),
    "playback.toggle": () => media.togglePlayback(),
    "playback.playSelection": () => editing.playSelection(),
    "playback.playSelectionToEnd": () => editing.playSelectionToEnd(),
    "playback.playLine": () => editing.playCurrent(),
    "playback.playBefore": () => editing.playPreview("before"),
    "playback.playAfter": () => editing.playPreview("after"),
    "playback.playFirst": () => editing.playPreview("first"),
    "playback.playLast": () => editing.playPreview("last"),
    "timing.commitNext": () => editing.commitAndNext(),
    "nav.framePrev": () => media.stepFrameBy(-1),
    "nav.frameNext": () => media.stepFrameBy(1),
    "nav.boundaryPrev": () => seekToBoundary(-1),
    "nav.boundaryNext": () => seekToBoundary(1),
    "nav.jumpPrev": () => media.seek(Math.max(0, getPlayheadMs() - JUMP_MS)),
    "nav.jumpNext": () => media.seek(getPlayheadMs() + JUMP_MS),
    "nav.gotoStart": () => {
      if (editing.activeItem) media.seek(editing.activeItem.start);
    },
    "nav.gotoEnd": () => {
      if (editing.activeItem) media.seek(editing.activeItem.end);
    },
    "view.zoomIn": () => timeline.zoomBy(1.25),
    "view.zoomOut": () => timeline.zoomBy(1 / 1.25),
    "view.reload": () => void reloadApp({ hard: false, dirty: isDirty }),
    "view.hardReload": () => void reloadApp({ hard: true, dirty: isDirty }),
    // Quit is a desktop-only action. On web the browser keeps its own shortcut.
    ...(isDesktopApp() && {
      "app.quit": () => void quitApp({ dirty: isDirty }),
    }),
  };

  // The handler reads the latest state through a ref, so one window listener serves every render.
  const onKeyDown = (e: KeyboardEvent) => {
    const binding = eventToBinding(e);
    if (!binding) return;
    const id = findActionForBinding(bindings, binding);
    if (!id) return;
    // Global shortcuts (save) also work while a subtitle text field is focused.
    if (!GLOBAL_HOTKEYS.has(id) && isEditableTarget(e.target)) return;
    if (TAP_HOTKEYS.has(id) && !tap.session) return;
    // Enter on a focused button keeps its native click.
    if (
      id === "subtitle.insertFollowing" &&
      e.target instanceof HTMLButtonElement
    )
      return;
    const action = actions[id];
    if (!action) return;
    // A focused button would also click on Space, so drop focus first to toggle only once.
    if (id === "playback.toggle" && e.target instanceof HTMLElement)
      e.target.blur();
    e.preventDefault();
    action();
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
