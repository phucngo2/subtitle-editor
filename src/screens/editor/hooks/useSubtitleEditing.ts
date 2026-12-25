import { useAtom, useSetAtom } from "jotai";
import { useCallback, useEffect, useMemo } from "react";
import { editScriptAtom, scriptAtom } from "../../../state/script";
import { revealAtom, selectedIdsAtom } from "../../../state/ui";
import { createSubtitleItem } from "../../../utils/ass/ass";
import type { SubtitleItem } from "../../../utils/ass/types";
import { notify } from "../../../utils/notify";
import {
  createFollowingSubtitle,
  duplicateShift,
  insertAfter,
  insertByStart,
  mergeMissingStyles,
  moveItem,
  removeEvents,
  setSubtitleStyle,
  subtitlesFromClipboard,
  subtitlesToClipboard,
  totalCharCount,
  updateEvent,
} from "../../../utils/editor/subtitles";

const NEW_SUBTITLE_MS = 2000;
const FOLLOWING_SUBTITLE_MS = 5000;

type UseSubtitleEditingArgs = {
  /** Playhead position, used as the start of a subtitle added with "Add subtitle". */
  currentMs: number;
  playSubtitle: (item: SubtitleItem) => void;
};

/** Subtitle data, selection and clipboard actions shared by the Toolbar, Text Editor and Subtitle List groups. */
export const useSubtitleEditing = ({
  currentMs,
  playSubtitle,
}: UseSubtitleEditingArgs) => {
  const [script, setScript] = useAtom(scriptAtom);
  const editScript = useSetAtom(editScriptAtom);
  const [selectedIds, setSelectedIds] = useAtom(selectedIdsAtom);
  const [reveal, setReveal] = useAtom(revealAtom);

  const events = script.events;
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const totalCharacters = useMemo(() => totalCharCount(events), [events]);
  const activeId = selectedIds[selectedIds.length - 1] ?? null;
  const activeIndex = events.findIndex((event) => event.id === activeId);
  const activeItem = events.find((event) => event.id === activeId) ?? null;
  const selectedStyles = new Set(
    events
      .filter((event) => selectedSet.has(event.id))
      .map((event) => event.style),
  );
  const selectedStyle =
    selectedStyles.size === 1 ? (activeItem?.style ?? null) : null;
  const defaultStyle = script.styles[0]?.Name ?? "Default";
  const canPlayNext = activeId !== null && activeIndex < events.length - 1;

  const selectSubtitle = useCallback((id: string, additive: boolean) => {
    setSelectedIds((prev) => {
      if (!additive) return [id];
      return prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
    });
  }, []);

  // Undo or redo can remove subtitles, so drop selected ids that no longer exist.
  useEffect(() => {
    const ids = new Set(events.map((event) => event.id));
    setSelectedIds((prev) => {
      const next = prev.filter((id) => ids.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [events]);

  const focusSubtitle = (id: string) => {
    setSelectedIds([id]);
    setReveal({ id });
  };

  // Stable identity lets the virtualized list skip re-rendering rows when unrelated state changes.
  const moveSubtitle = useCallback(
    (from: number, to: number) =>
      setScript((s) => ({ ...s, events: moveItem(s.events, from, to) })),
    [setScript],
  );

  /** `coalesceKey` merges consecutive edits (one drag, one typing session) into a single undo step. */
  const patchSubtitle = (
    id: string,
    patch: Partial<SubtitleItem>,
    coalesceKey: string | null = null,
  ) => {
    editScript(
      (s) => ({ ...s, events: updateEvent(s.events, id, patch) }),
      coalesceKey,
    );
  };

  const patchActive = (patch: Partial<SubtitleItem>, coalesceKey?: string) => {
    if (activeId) patchSubtitle(activeId, patch, coalesceKey ?? null);
  };

  const setStyleForSelection = (style: string) => {
    setScript((s) => ({
      ...s,
      events: setSubtitleStyle(s.events, selectedSet, style),
    }));
  };

  /** Moves the selection to the previous or next row, like Aegisub's Alt+Up / Alt+Down. */
  const stepSelection = (step: number) => {
    if (events.length === 0) return;
    const next = Math.min(
      events.length - 1,
      Math.max(0, activeIndex === -1 ? 0 : activeIndex + step),
    );
    focusSubtitle(events[next].id);
  };

  const selectAll = () => setSelectedIds(events.map((event) => event.id));

  const duplicateSelection = () => {
    if (selectedSet.size === 0) return;
    const result = duplicateShift(events, selectedSet);
    setScript((s) => ({ ...s, events: result.events }));
    setSelectedIds(result.ids);
  };

  const addSubtitle = () => {
    const item = createSubtitleItem({
      start: Math.round(currentMs),
      end: Math.round(currentMs) + NEW_SUBTITLE_MS,
      style: defaultStyle,
    });
    setScript((s) => ({
      ...s,
      events: insertAfter(s.events, activeId, [item]),
    }));
    setSelectedIds([item.id]);
  };

  const drawSubtitle = (start: number, end: number) => {
    const item = createSubtitleItem({
      start: Math.round(start),
      end: Math.round(end),
      style: defaultStyle,
    });
    setScript((s) => ({
      ...s,
      events: insertByStart(s.events, item),
    }));
    setSelectedIds([item.id]);
  };

  const insertFollowingSubtitle = () => {
    if (activeId === null) return;
    const item = createFollowingSubtitle(
      events,
      activeId,
      defaultStyle,
      FOLLOWING_SUBTITLE_MS,
    );
    if (!item) return;
    setScript((s) => ({
      ...s,
      events: insertAfter(s.events, activeId, [item]),
    }));
    setSelectedIds([item.id]);
  };

  const deleteSelection = () => {
    if (selectedSet.size === 0) return;
    setScript((s) => ({ ...s, events: removeEvents(s.events, selectedSet) }));
    setSelectedIds([]);
  };

  const copySelection = async (): Promise<boolean> => {
    const items = events.filter((event) => selectedSet.has(event.id));
    if (items.length === 0) return false;
    try {
      await navigator.clipboard.writeText(subtitlesToClipboard(items, script));
      notify(`Copied ${items.length} subtitle(s)`);
      return true;
    } catch {
      notify("Could not write to the clipboard.");
      return false;
    }
  };

  const cutSelection = async () => {
    if (await copySelection()) deleteSelection();
  };

  const pasteFromClipboard = async () => {
    let text: string;
    try {
      text = await navigator.clipboard.readText();
    } catch {
      notify("Could not read the clipboard.");
      return;
    }
    const parsed = subtitlesFromClipboard(text);
    if (parsed.events.length === 0) {
      notify("Clipboard has no .ass subtitles.");
      return;
    }
    setScript((s) => ({
      ...s,
      styles: mergeMissingStyles(s.styles, parsed.styles),
      events: insertAfter(s.events, activeId, parsed.events),
    }));
    setSelectedIds(parsed.events.map((event) => event.id));
    notify(`Pasted ${parsed.events.length} subtitle(s)`);
  };

  const playCurrent = () => {
    if (activeItem) playSubtitle(activeItem);
  };

  const playNext = () => {
    const next = events[activeIndex + 1];
    if (activeIndex === -1 || !next) return;
    focusSubtitle(next.id);
    playSubtitle(next);
  };

  return {
    script,
    events,
    selectedIds,
    selectedSet,
    selectedStyle,
    totalCharacters,
    activeItem,
    canPlayNext,
    reveal,
    setSelectedIds,
    selectSubtitle,
    selectAll,
    stepSelection,
    duplicateSelection,
    addSubtitle,
    drawSubtitle,
    insertFollowingSubtitle,
    deleteSelection,
    copySelection,
    cutSelection,
    pasteFromClipboard,
    playCurrent,
    playNext,
    moveSubtitle,
    patchSubtitle,
    patchActive,
    setStyleForSelection,
  };
};

export type SubtitleEditing = ReturnType<typeof useSubtitleEditing>;
