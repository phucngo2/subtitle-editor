import {
  Button,
  FileButton,
  Group,
  ScrollArea,
  Stack,
  Text,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import {
  ClipboardPaste,
  Copy,
  FolderOpen,
  Plus,
  Redo2,
  Scissors,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SubtitleList } from "../components/editor/SubtitleList";
import { useSaveDocument } from "../hooks/useSaveDocument";
import { SubtitlePanel } from "../components/editor/SubtitlePanel";
import { SubtitlePreview } from "../components/editor/SubtitlePreview";
import { Waveform } from "../components/editor/Waveform";
import { IconButton } from "../components/IconButton";
import { NumberField } from "../components/NumberField";
import { MediaControls } from "../components/editor/MediaControls";
import { frameRateAtom } from "../state/frameRate";
import { pendingMediaFileAtom } from "../state/media";
import { dialogAtom, revealAtom, selectedIdsAtom } from "../state/ui";
import {
  canRedoAtom,
  canUndoAtom,
  editScriptAtom,
  redoAtom,
  scriptAtom,
  undoAtom,
} from "../state/script";
import { createSubtitleItem } from "../utils/ass/ass";
import type { SubtitleItem } from "../utils/ass/types";
import { decodeWaveform } from "../utils/editor/media";
import { notify } from "../utils/notify";
import {
  duplicateShift,
  insertAfter,
  insertByStart,
  createFollowingSubtitle,
  mergeMissingStyles,
  moveItem,
  removeEvents,
  setSubtitleStyle,
  subtitlesFromClipboard,
  subtitlesToClipboard,
  totalCharCount,
  updateEvent,
} from "../utils/editor/subtitles";
import {
  clampZoom,
  DEFAULT_PX_PER_SECOND,
  fitZoom,
  stepFrame,
} from "../utils/editor/timeline";

/** Timeline length when no media is loaded. */
const DEFAULT_TIMELINE_MS = 60_000;
const NEW_SUBTITLE_MS = 2000;
const FOLLOWING_SUBTITLE_MS = 5000;
const MIN_VIDEO_PERCENT = 20;
const MAX_VIDEO_PERCENT = 80;
// The timeline and subtitle panel need this much width to keep their fields on one row.
const MIN_SIDE_PANEL_PX = 420;
const clampVideoPercent = (value: number): number =>
  Math.min(MAX_VIDEO_PERCENT, Math.max(MIN_VIDEO_PERCENT, Math.round(value)));

const isEditableTarget = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLElement)) return false;
  // Dialogs own their keyboard shortcuts, so editor shortcuts stay off while one is focused.
  if (target.closest('[role="dialog"]')) return true;
  return (
    target.isContentEditable ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)
  );
};

export const EditorScreen = () => {
  const [script, setScript] = useAtom(scriptAtom);
  const editScript = useSetAtom(editScriptAtom);
  const canUndo = useAtomValue(canUndoAtom);
  const canRedo = useAtomValue(canRedoAtom);
  const undo = useSetAtom(undoAtom);
  const redo = useSetAtom(redoAtom);
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [frameRate, setFrameRate] = useAtom(frameRateAtom);
  const [mediaDurationMs, setMediaDurationMs] = useState(0);
  const [peaks, setPeaks] = useState<Float32Array | null>(null);
  const [selectedIds, setSelectedIds] = useAtom(selectedIdsAtom);
  const [reveal, setReveal] = useAtom(revealAtom);
  const [pxPerSecond, setPxPerSecond] = useState(DEFAULT_PX_PER_SECOND);
  const [currentMs, setCurrentMs] = useState(0);
  const setDialog = useSetAtom(dialogAtom);
  const [pendingMedia, setPendingMedia] = useAtom(pendingMediaFileAtom);
  const { save, saveAs } = useSaveDocument(notify);
  const mediaRef = useRef<HTMLVideoElement>(null);
  /** Set by "Play Current" / "Play Next"; playback pauses once the video reaches this time. */
  const playUntilMs = useRef<number | null>(null);
  const loadId = useRef(0);
  const waveWrapRef = useRef<HTMLDivElement>(null);

  const events = script.events;
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const totalCharacters = useMemo(() => totalCharCount(events), [events]);
  const activeId = selectedIds[selectedIds.length - 1] ?? null;
  const activeItem = events.find((event) => event.id === activeId) ?? null;
  const selectedStyles = new Set(
    events
      .filter((event) => selectedSet.has(event.id))
      .map((event) => event.style),
  );
  const selectedStyle =
    selectedStyles.size === 1 ? (activeItem?.style ?? null) : null;

  const lastEnd = events.reduce((max, event) => Math.max(max, event.end), 0);
  const baseDuration =
    mediaUrl && mediaDurationMs > 0
      ? mediaDurationMs
      : Math.max(DEFAULT_TIMELINE_MS, lastEnd + 10_000);
  const timelineMs = Math.max(baseDuration, lastEnd);

  // The zoom floor is the width that fits the whole timeline, so zooming out never shows empty space.
  const [waveWidth, setWaveWidth] = useState(0);
  // Share of the row given to the video; the rest goes to the timeline and subtitle panel.
  const [videoPercent, setVideoPercent] = useState(50);
  const layoutRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = waveWrapRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setWaveWidth(el.clientWidth));
    observer.observe(el);
    setWaveWidth(el.clientWidth);
    return () => observer.disconnect();
  }, []);
  const minZoom = fitZoom(waveWidth, timelineMs);
  const effectivePx = Math.max(pxPerSecond, minZoom);

  // Release the previous object URL when a new media file is loaded or the screen unmounts.
  useEffect(() => {
    if (!mediaUrl) return;
    return () => URL.revokeObjectURL(mediaUrl);
  }, [mediaUrl]);

  const handleMediaChange = async (file: File | null) => {
    if (!file) return;
    const id = ++loadId.current;
    setMediaUrl(URL.createObjectURL(file));
    setMediaDurationMs(0);
    setPeaks(null);
    setCurrentMs(0);
    notifications.show({
      id: "waveform",
      message: "Decoding waveform…",
      loading: true,
      autoClose: false,
    });
    try {
      const decoded = await decodeWaveform(file);
      if (id !== loadId.current) return;
      setPeaks(decoded.peaks);
      notifications.hide("waveform");
    } catch {
      if (id !== loadId.current) return;
      notifications.update({
        id: "waveform",
        message:
          "Waveform unavailable for this file. Playback and editing still work.",
        loading: false,
        autoClose: true,
      });
    }
  };

  const seek = (ms: number) => {
    const video = mediaRef.current;
    if (video && mediaUrl) video.currentTime = ms / 1000;
    playUntilMs.current = null;
    setCurrentMs(ms);
  };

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

  const zoomBy = (factor: number) => {
    setPxPerSecond((p) => clampZoom(Math.max(p, minZoom) * factor, minZoom));
  };

  /** Moves the selection to the previous or next row, like Aegisub's Alt+Up / Alt+Down. */
  const stepSelection = (step: number) => {
    if (events.length === 0) return;
    const index = events.findIndex((event) => event.id === activeId);
    const next = Math.min(
      events.length - 1,
      Math.max(0, index === -1 ? 0 : index + step),
    );
    setSelectedIds([events[next].id]);
    setReveal({ id: events[next].id });
  };

  const duplicateSelection = () => {
    if (selectedSet.size === 0) return;
    const result = duplicateShift(events, selectedSet);
    setScript((s) => ({ ...s, events: result.events }));
    setSelectedIds(result.ids);
  };

  const togglePlayback = () => {
    const video = mediaRef.current;
    if (!video || !mediaUrl) return;
    playUntilMs.current = null;
    if (video.paused) void video.play();
    else video.pause();
  };

  /** Seeks to a subtitle, plays it, and pauses when its end time is reached. */
  const playSubtitle = (item: SubtitleItem) => {
    const video = mediaRef.current;
    if (!video || !mediaUrl) return;
    seek(item.start);
    playUntilMs.current = item.end;
    void video.play();
  };

  const playCurrent = () => {
    if (activeItem) playSubtitle(activeItem);
  };

  const playNext = () => {
    const index = events.findIndex((event) => event.id === activeId);
    const next = events[index + 1];
    if (index === -1 || !next) return;
    setSelectedIds([next.id]);
    setReveal({ id: next.id });
    playSubtitle(next);
  };

  /** Pauses playback and moves the cursor one frame forward or back, like Aegisub's Left/Right keys. */
  const stepFrameBy = (direction: 1 | -1) => {
    const video = mediaRef.current;
    const hasVideo = video !== null && mediaUrl !== null;
    if (hasVideo) video.pause();
    const fromMs = hasVideo ? video.currentTime * 1000 : currentMs;
    seek(stepFrame(fromMs, frameRate, direction));
  };

  const addSubtitle = () => {
    const item = createSubtitleItem({
      start: Math.round(currentMs),
      end: Math.round(currentMs) + NEW_SUBTITLE_MS,
      style: script.styles[0]?.Name ?? "Default",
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
      style: script.styles[0]?.Name ?? "Default",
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
      script.styles[0]?.Name ?? "Default",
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

  // Keyboard shortcuts follow Aegisub's defaults where this editor has the feature. They apply only when
  // focus is not in a text field, so native text editing still works there.
  useEffect(() => {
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

      if (!mod) {
        if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
          e.preventDefault();
          stepSelection(e.key === "ArrowUp" ? -1 : 1);
        } else if (
          !e.altKey &&
          !e.shiftKey &&
          (e.key === "ArrowLeft" || e.key === "ArrowRight")
        ) {
          e.preventDefault();
          stepFrameBy(e.key === "ArrowRight" ? 1 : -1);
        } else if (
          e.key === "Enter" &&
          !(e.target instanceof HTMLButtonElement)
        ) {
          e.preventDefault();
          insertFollowingSubtitle();
        } else if (e.key === " " && !e.altKey && !e.shiftKey) {
          // A focused button would also click on Space, so drop focus first to toggle only once.
          if (e.target instanceof HTMLElement) e.target.blur();
          e.preventDefault();
          togglePlayback();
        }
        return;
      }

      // Keypad keys are matched by physical code so Ctrl+Numpad works regardless of NumLock.
      if (e.code === "Numpad8" || e.code === "Numpad2")
        stepSelection(e.code === "Numpad8" ? -1 : 1);
      else if (e.code === "NumpadAdd") zoomBy(1.25);
      else if (e.code === "NumpadSubtract") zoomBy(1 / 1.25);
      else if (key === "z" && !e.shiftKey) undo();
      else if (key === "y" || (key === "z" && e.shiftKey)) redo();
      else if (key === "c") void copySelection();
      else if (key === "x") void cutSelection();
      else if (key === "v") void pasteFromClipboard();
      else if (key === "a") setSelectedIds(events.map((event) => event.id));
      else if (key === "d" && !e.shiftKey) duplicateSelection();
      else if (key === "f") setDialog("find");
      else if (key === "1" && activeItem) seek(activeItem.start);
      else if (key === "2" && activeItem) seek(activeItem.end);
      // Cmd on macOS sends Backspace for the Delete key, so both keys are accepted with the modifier.
      else if (e.key === "Delete" || e.key === "Backspace") deleteSelection();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  // Loads media picked in the File dialog.
  useEffect(() => {
    if (!pendingMedia) return;
    setPendingMedia(null);
    void handleMediaChange(pendingMedia);
  });

  return (
    <Stack className="screen editor-screen" px="md" py="md">
      <Group
        className="editor-toolbar"
        gap="xs"
        wrap="wrap"
        role="group"
        aria-label="Editor controls"
      >
        <FileButton
          onChange={(file) => void handleMediaChange(file)}
          accept="video/*,audio/*"
        >
          {(props) => (
            <Button
              {...props}
              leftSection={<FolderOpen size={16} aria-hidden="true" />}
            >
              Open media
            </Button>
          )}
        </FileButton>
        <IconButton
          label="Undo"
          icon={Undo2}
          disabled={!canUndo}
          onClick={() => undo()}
        />
        <IconButton
          label="Redo"
          icon={Redo2}
          disabled={!canRedo}
          onClick={() => redo()}
        />
        <IconButton
          label="Zoom out"
          icon={ZoomOut}
          onClick={() => zoomBy(1 / 1.25)}
        />
        <IconButton
          label="Zoom in"
          icon={ZoomIn}
          onClick={() => zoomBy(1.25)}
        />
        <NumberField
          size="xs"
          w={130}
          min={1}
          max={240}
          step={0.001}
          decimalScale={3}
          suffix=" fps"
          aria-label="Frame rate"
          value={frameRate}
          onChange={(value) => {
            if (typeof value === "number" && value > 0) setFrameRate(value);
          }}
        />
        <IconButton
          label="Add subtitle"
          icon={Plus}
          variant="filled"
          onClick={addSubtitle}
        />
        <IconButton
          label="Copy"
          icon={Copy}
          disabled={selectedIds.length === 0}
          onClick={() => void copySelection()}
        />
        <IconButton
          label="Cut"
          icon={Scissors}
          disabled={selectedIds.length === 0}
          onClick={() => void cutSelection()}
        />
        <IconButton
          label="Paste"
          icon={ClipboardPaste}
          onClick={() => void pasteFromClipboard()}
        />
        <IconButton
          label="Delete (Ctrl/Cmd + Delete)"
          icon={Trash2}
          color="red"
          disabled={selectedIds.length === 0}
          onClick={deleteSelection}
        />
        <Text size="xs" c="dimmed">
          {selectedIds.length} subtitle(s) selected.
        </Text>
      </Group>

      <ScrollArea
        className="editor-scroll"
        type="auto"
        styles={{
          // Let the grid fill the viewport height so the list row can stretch.
          content: {
            display: "flex",
            flexDirection: "column",
            minHeight: "100%",
          },
        }}
      >
        <div
          ref={layoutRef}
          className="editor-layout"
          style={{
            gridTemplateColumns: `min(calc((100% - 12px) * ${videoPercent} / 100), calc(100% - 12px - ${MIN_SIDE_PANEL_PX}px)) 12px minmax(0, 1fr)`,
          }}
        >
          <div className="editor-layout-video">
            {/* The subtitle canvas is positioned against the video's offset, so both share this frame. */}
            <div className="editor-media-frame">
              {mediaUrl ? (
                <video
                  ref={mediaRef}
                  className="editor-media"
                  src={mediaUrl}
                  playsInline
                  onClick={togglePlayback}
                  onLoadedMetadata={(e) => {
                    const seconds = e.currentTarget.duration;
                    if (Number.isFinite(seconds))
                      setMediaDurationMs(seconds * 1000);
                  }}
                  onTimeUpdate={(e) => {
                    const ms = e.currentTarget.currentTime * 1000;
                    setCurrentMs(ms);
                    if (
                      playUntilMs.current !== null &&
                      ms >= playUntilMs.current
                    ) {
                      playUntilMs.current = null;
                      e.currentTarget.pause();
                    }
                  }}
                />
              ) : (
                <div className="editor-media-placeholder">
                  Open a video or audio file to preview it here.
                </div>
              )}
              {mediaUrl && (
                <SubtitlePreview
                  videoRef={mediaRef}
                  source={mediaUrl}
                  script={script}
                  currentMs={currentMs}
                />
              )}
            </div>
            {mediaUrl && (
              <MediaControls
                videoRef={mediaRef}
                source={mediaUrl}
                currentMs={currentMs}
                durationMs={mediaDurationMs}
                canPlayCurrent={activeItem !== null}
                canPlayNext={
                  activeId !== null &&
                  events.findIndex((event) => event.id === activeId) <
                    events.length - 1
                }
                onSeek={seek}
                onTogglePlay={togglePlayback}
                onStepFrame={stepFrameBy}
                onPlayCurrent={playCurrent}
                onPlayNext={playNext}
                onInsertHere={addSubtitle}
              />
            )}
          </div>

          <div
            className="editor-layout-splitter"
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize video area"
            aria-valuemin={MIN_VIDEO_PERCENT}
            aria-valuemax={MAX_VIDEO_PERCENT}
            aria-valuenow={videoPercent}
            tabIndex={0}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
              const rect = layoutRef.current?.getBoundingClientRect();
              if (!rect || rect.width === 0) return;
              setVideoPercent(
                clampVideoPercent(((e.clientX - rect.left) / rect.width) * 100),
              );
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft")
                setVideoPercent((p) => clampVideoPercent(p - 2));
              if (e.key === "ArrowRight")
                setVideoPercent((p) => clampVideoPercent(p + 2));
            }}
          />
          <div className="editor-layout-wave" ref={waveWrapRef}>
            <Waveform
              hasMedia={mediaUrl !== null}
              peaks={peaks}
              durationMs={timelineMs}
              pxPerSecond={effectivePx}
              events={events}
              selectedIds={selectedSet}
              draggableId={selectedIds.length === 1 ? selectedIds[0] : null}
              currentMs={currentMs}
              onSeek={seek}
              onDraw={drawSubtitle}
              onSelect={selectSubtitle}
              onTimingChange={(id, start, end, gestureKey) =>
                patchSubtitle(id, { start, end }, gestureKey)
              }
              onZoomBy={zoomBy}
            />
          </div>

          <div className="editor-layout-panel">
            <SubtitlePanel
              item={activeItem}
              styleNames={script.styles.map((style) => style.Name)}
              totalCharacters={totalCharacters}
              selectedStyle={selectedStyle}
              onStyleChange={(style) =>
                setScript((s) => ({
                  ...s,
                  events: setSubtitleStyle(s.events, selectedSet, style),
                }))
              }
              onChange={(patch, coalesceKey) =>
                activeId && patchSubtitle(activeId, patch, coalesceKey ?? null)
              }
            />
          </div>

          <div className="editor-layout-list">
            <SubtitleList
              events={events}
              selectedIds={selectedSet}
              onSelectionChange={setSelectedIds}
              onMove={moveSubtitle}
              revealRequest={reveal}
            />
          </div>
        </div>
      </ScrollArea>
    </Stack>
  );
};
