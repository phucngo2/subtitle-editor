import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { useCallback, useEffect, useMemo } from "react";
import { editScriptAtom, scriptAtom } from "@/modules/ass/state/script";
import { frameRateAtom } from "@/modules/timeline/state/frameRate";
import { confirmAction } from "@/modules/app/utils/confirm";
import { confirmDeleteAtom } from "@/modules/settings/state/preferences";
import { frameTimesAtom } from "@/modules/media/state/frameTimes";
import { autoPlayOnCommitAtom } from "@/modules/timeline/state/timelineDisplay";
import {
  followingDurationAtom,
  inheritActorAtom,
  inheritEffectAtom,
  newSubtitleActorAtom,
  newSubtitleLayerAtom,
  newSubtitleStyleAtom,
  inheritStyleAtom,
  subtitleDurationAtom,
} from "@/modules/settings/state/preferences";
import { getPlayheadMs } from "@/modules/timeline/state/playhead";
import { revealAtom, selectedIdsAtom } from "@/state/ui";
import { createSubtitleItem } from "@/modules/ass/utils/ass";
import type { AssScript, SubtitleItem } from "@/modules/ass/utils/types";
import { notify } from "@/helpers/notify";
import {
  applyGaps,
  applyLeadInOut,
  createFollowingSubtitle,
  createPrecedingSubtitle,
  duplicateShift,
  insertAfter,
  insertBefore,
  insertByStart,
  joinSubtitles,
  mergeMissingStyles,
  moveItem,
  nudgeFrame,
  pasteOverSubtitles,
  patchEvents,
  removeEvents,
  setSubtitleStyle,
  sortByStart,
  splitSubtitle,
  subtitlesFromClipboard,
  subtitlesFromPlainText,
  subtitlesToClipboard,
  swapSubtitleContent,
  toggleComment,
  updateEvent,
  inheritedFields,
} from "@/modules/subtitles/utils/subtitles";
import {
  MIN_SUBTITLE_MS,
  previewRange,
  snapToFrame,
  type PreviewEdge,
} from "@/modules/timeline/utils/timeline";

/** Each half of a split must be at least this long. */
const MIN_SPLIT_MS = MIN_SUBTITLE_MS;

type UseSubtitleEditingArgs = {
  playSubtitle: (item: Pick<SubtitleItem, "start" | "end">) => void;
  playFrom: (ms: number) => void;
};

/** Subtitle data, selection and clipboard actions shared by the Toolbar, Text Editor and Subtitle List groups. */
export const useSubtitleEditing = ({
  playSubtitle,
  playFrom,
}: UseSubtitleEditingArgs) => {
  const [script, setScript] = useAtom(scriptAtom);
  const editScript = useSetAtom(editScriptAtom);
  const [selectedIds, setSelectedIds] = useAtom(selectedIdsAtom);
  const [reveal, setReveal] = useAtom(revealAtom);
  const frameRate = useAtomValue(frameRateAtom);
  const frameTimes = useAtomValue(frameTimesAtom);
  const autoPlayOnCommit = useAtomValue(autoPlayOnCommitAtom);
  const confirmDelete = useAtomValue(confirmDeleteAtom);
  const subtitleDuration = useAtomValue(subtitleDurationAtom);
  const followingDuration = useAtomValue(followingDurationAtom);
  const inheritStyle = useAtomValue(inheritStyleAtom);
  const inheritActor = useAtomValue(inheritActorAtom);
  const inheritEffect = useAtomValue(inheritEffectAtom);
  const newSubtitleStyle = useAtomValue(newSubtitleStyleAtom);
  const newSubtitleActor = useAtomValue(newSubtitleActorAtom);
  const newSubtitleLayer = useAtomValue(newSubtitleLayerAtom);

  const events = script.events;
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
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
  // A fixed style that no longer exists in the script falls back to the default style.
  const fixedStyle =
    newSubtitleStyle !== null &&
    script.styles.some((style) => style.Name === newSubtitleStyle)
      ? newSubtitleStyle
      : null;
  /** Style, actor, effect and layer for a new subtitle made from `id`, following the Editor settings. */
  const inheritFrom = (source: SubtitleItem | null) =>
    inheritedFields(source, defaultStyle, {
      style: inheritStyle,
      actor: inheritActor,
      effect: inheritEffect,
      fixedStyle,
      fixedActor: newSubtitleActor,
      fixedLayer: newSubtitleLayer,
    });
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

  /** Layer, actor, effect and margins apply to every selected line, as in Aegisub. */
  const patchSelection = (
    patch: Partial<Omit<SubtitleItem, "id">>,
    coalesceKey?: string,
  ) => {
    if (selectedSet.size === 0) return;
    editScript(
      (s) => ({ ...s, events: patchEvents(s.events, selectedSet, patch) }),
      coalesceKey ?? null,
    );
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

  const duplicateSubtitles = (ids: Set<string>, direction: 1 | -1 = 1) => {
    if (ids.size === 0) return;
    const result = duplicateShift(events, ids, direction);
    setScript((s) => ({ ...s, events: result.events }));
    setSelectedIds(result.ids);
  };

  const duplicateSelection = () => duplicateSubtitles(selectedSet);
  const duplicateSelectionBackward = () => duplicateSubtitles(selectedSet, -1);

  const insertSubtitleBefore = (id: string) => {
    const fields = inheritFrom(events.find((event) => event.id === id) ?? null);
    const item = createPrecedingSubtitle(
      events,
      id,
      fields.style,
      followingDuration,
      fields,
    );
    if (!item) return;
    setScript((s) => ({
      ...s,
      events: insertBefore(s.events, id, [item]),
    }));
    setSelectedIds([item.id]);
  };

  const insertSubtitleAfter = (id: string) => {
    const fields = inheritFrom(events.find((event) => event.id === id) ?? null);
    const item = createFollowingSubtitle(
      events,
      id,
      fields.style,
      followingDuration,
      fields,
    );
    if (!item) return null;
    setScript((s) => ({
      ...s,
      events: insertAfter(s.events, id, [item]),
    }));
    setSelectedIds([item.id]);
    return item.id;
  };

  /** Splits the active subtitle at the playhead. Does nothing when the playhead is too close to an edge. */
  const splitAtPlayhead = () => {
    if (activeId === null) return;
    const result = splitSubtitle(
      events,
      activeId,
      snapToFrame(getPlayheadMs(), frameRate, frameTimes),
      MIN_SPLIT_MS,
    );
    if (!result) {
      notify("Move the playhead inside the subtitle to split it.");
      return;
    }
    setScript((s) => ({ ...s, events: result.events }));
    setSelectedIds(result.ids);
  };

  const joinSelection = () => {
    const result = joinSubtitles(events, selectedSet);
    if (!result) {
      notify("Select two or more subtitles to join.");
      return;
    }
    setScript((s) => ({ ...s, events: result.events }));
    setSelectedIds([result.id]);
  };

  const addSubtitle = () => {
    const item = createSubtitleItem({
      start: Math.round(getPlayheadMs()),
      end: Math.round(getPlayheadMs()) + subtitleDuration,
      ...inheritFrom(activeItem),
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
      ...inheritFrom(activeItem),
    });
    setScript((s) => ({
      ...s,
      events: insertByStart(s.events, item),
    }));
    setSelectedIds([item.id]);
  };

  const insertFollowingSubtitle = () => {
    if (activeId !== null) insertSubtitleAfter(activeId);
  };

  const insertPrecedingSubtitle = () => {
    if (activeId !== null) insertSubtitleBefore(activeId);
  };

  const removeSelection = () => {
    if (selectedSet.size === 0) return;
    setScript((s) => ({ ...s, events: removeEvents(s.events, selectedSet) }));
    setSelectedIds([]);
  };

  /** Deletes the selected subtitles, asking first when the confirm setting is on. */
  const deleteSelection = async () => {
    if (selectedSet.size === 0) return;
    if (
      confirmDelete &&
      !(await confirmAction(
        `Delete ${selectedSet.size} subtitle(s)?`,
        "Delete subtitles?",
      ))
    )
      return;
    removeSelection();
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
    if (await copySelection()) removeSelection();
  };

  const readClipboardText = async (): Promise<string | null> => {
    try {
      return await navigator.clipboard.readText();
    } catch {
      notify("Could not read the clipboard.");
      return null;
    }
  };

  const readClipboardScript = async (): Promise<AssScript | null> => {
    const text = await readClipboardText();
    if (text === null) return null;
    const parsed = subtitlesFromClipboard(text);
    if (parsed.events.length === 0) {
      notify("Clipboard has no .ass subtitles.");
      return null;
    }
    return parsed;
  };

  /** Pastes .ass subtitles, or plain text such as lyrics as one new line per text line. */
  const pasteFromClipboard = async () => {
    const text = await readClipboardText();
    if (text === null) return;
    const parsed = subtitlesFromClipboard(text);
    if (parsed.events.length === 0) {
      const lines = subtitlesFromPlainText(
        text,
        activeItem?.style ?? defaultStyle,
      );
      if (lines.length === 0) {
        notify("The clipboard is empty.");
        return;
      }
      setScript((s) => ({
        ...s,
        events: insertAfter(s.events, activeId, lines),
      }));
      setSelectedIds([lines[0].id]);
      setReveal({ id: lines[0].id });
      notify(
        `Pasted ${lines.length} text line(s). Time each one, then press G to commit and move on.`,
      );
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

  const pasteOverSelection = async () => {
    const ids = new Set(selectedSet);
    if (ids.size === 0) {
      notify("Select subtitles to paste over.");
      return;
    }
    const parsed = await readClipboardScript();
    if (!parsed) return;
    setScript((s) => ({
      ...s,
      styles: mergeMissingStyles(s.styles, parsed.styles),
      events: pasteOverSubtitles(s.events, ids, parsed.events),
    }));
    notify(
      `Pasted over ${Math.min(ids.size, parsed.events.length)} subtitle(s)`,
    );
  };

  const playCurrent = () => {
    if (activeItem) playSubtitle(activeItem);
  };

  /** Plays a short window around the active line's edges (Aegisub's Q, W, E and D). */
  const playPreview = (edge: PreviewEdge) => {
    if (activeItem) playSubtitle(previewRange(activeItem, edge));
  };

  /**
   * Aegisub's timing-mode commit: moves to the next line and plays it. On the last line it adds a
   * following line instead, so timing can continue without leaving the keyboard.
   */
  const commitAndNext = () => {
    if (activeId === null) return;
    const next = events[activeIndex + 1];
    if (!next) {
      const id = insertSubtitleAfter(activeId);
      if (id) setReveal({ id });
      return;
    }
    focusSubtitle(next.id);
    if (autoPlayOnCommit) playSubtitle(next);
  };

  const playNext = () => {
    const next = events[activeIndex + 1];
    if (activeIndex === -1 || !next) return;
    focusSubtitle(next.id);
    playSubtitle(next);
  };

  /** Plays from the earliest start to the latest end of the selection. */
  const playSelection = () => {
    const selected = events.filter((event) => selectedSet.has(event.id));
    if (selected.length === 0) return;
    playSubtitle({
      start: Math.min(...selected.map((event) => event.start)),
      end: Math.max(...selected.map((event) => event.end)),
    });
  };

  /** Plays from the earliest start of the selection to the end of the media. */
  const playSelectionToEnd = () => {
    const starts = events
      .filter((event) => selectedSet.has(event.id))
      .map((event) => event.start);
    if (starts.length === 0) return;
    playFrom(Math.min(...starts));
  };

  const toggleCommentSelection = () => {
    if (selectedSet.size === 0) return;
    setScript((s) => ({
      ...s,
      events: toggleComment(s.events, selectedSet),
    }));
  };

  const sortByTime = () => {
    if (events.length < 2) return;
    setScript((s) => ({ ...s, events: sortByStart(s.events) }));
  };

  /** Swaps text and style between the two selected subtitles, keeping their timings. */
  const swapSelection = () => {
    if (selectedIds.length !== 2) {
      notify("Select exactly two subtitles to swap.");
      return;
    }
    const [first, second] = events
      .filter((event) => selectedSet.has(event.id))
      .map((event) => event.id);
    if (!first || !second) return;
    setScript((s) => ({
      ...s,
      events: swapSubtitleContent(s.events, first, second),
    }));
  };

  /** Inserts or removes a gap between the selected subtitles. */
  const applyGapToSelection = (gapMs: number, mode: "insert" | "remove") => {
    if (selectedSet.size === 0) return;
    setScript((s) => ({
      ...s,
      events: applyGaps(s.events, selectedSet, gapMs, mode),
    }));
  };

  const applyLeadToSelection = (leadInMs: number, leadOutMs: number) => {
    if (selectedSet.size === 0) return;
    setScript((s) => ({
      ...s,
      events: applyLeadInOut(s.events, selectedSet, leadInMs, leadOutMs),
    }));
  };

  /** Moves one edge of the active subtitle by a single video frame. */
  const nudgeActiveFrame = (field: "start" | "end", direction: 1 | -1) => {
    if (activeId === null) return;
    editScript((s) => ({
      ...s,
      events: s.events.map((event) =>
        event.id === activeId
          ? nudgeFrame(event, field, direction, frameRate, frameTimes)
          : event,
      ),
    }));
  };

  return {
    script,
    events,
    selectedIds,
    selectedSet,
    selectedStyle,
    activeItem,
    canPlayNext,
    reveal,
    setSelectedIds,
    selectSubtitle,
    selectAll,
    stepSelection,
    duplicateSelection,
    duplicateSelectionBackward,
    duplicateSubtitles,
    addSubtitle,
    drawSubtitle,
    insertFollowingSubtitle,
    insertPrecedingSubtitle,
    insertSubtitleBefore,
    insertSubtitleAfter,
    splitAtPlayhead,
    joinSelection,
    deleteSelection,
    copySelection,
    cutSelection,
    pasteFromClipboard,
    pasteOverSelection,
    playCurrent,
    playNext,
    playPreview,
    commitAndNext,
    playSelection,
    playSelectionToEnd,
    toggleCommentSelection,
    sortByTime,
    applyLeadToSelection,
    applyGapToSelection,
    swapSelection,
    nudgeActiveFrame,
    moveSubtitle,
    patchSubtitle,
    patchActive,
    patchSelection,
    setStyleForSelection,
  };
};

export type SubtitleEditing = ReturnType<typeof useSubtitleEditing>;
