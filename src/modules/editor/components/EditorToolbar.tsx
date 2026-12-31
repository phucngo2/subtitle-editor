import { Button, FileButton, Group, Text } from "@mantine/core";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import {
  ClipboardPaste,
  Copy,
  CopyPlus,
  FolderOpen,
  Merge,
  Plus,
  Redo2,
  Scissors,
  SplitSquareHorizontal,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { IconButton } from "@/components/IconButton";
import { NumberField } from "@/components/NumberField";
import { frameRateAtom } from "@/modules/timeline/state/frameRate";
import { toolbarItemsAtom } from "@/state/layout";
import { type ToolbarItem } from "@/config/layout";
import { useHotkeyLabels } from "@/modules/hotkeys/hooks/useHotkeyLabels";
import { MEDIA_ACCEPT } from "@/modules/ass/utils/pickFile";
import {
  canRedoAtom,
  canUndoAtom,
  redoAtom,
  undoAtom,
} from "@/modules/ass/state/script";
import type { MediaPlayback } from "@/modules/media/hooks/useMediaPlayback";
import type { SubtitleEditing } from "@/modules/editor/hooks/useSubtitleEditing";
import type { Timeline } from "@/modules/timeline/hooks/useTimeline";

type EditorToolbarProps = {
  media: MediaPlayback;
  editing: SubtitleEditing;
  timeline: Timeline;
};

/** Toolbar group: open media, undo/redo, zoom, frame rate and subtitle clipboard actions. */
export const EditorToolbar = ({
  media,
  editing,
  timeline,
}: EditorToolbarProps) => {
  const hotkey = useHotkeyLabels();
  const canUndo = useAtomValue(canUndoAtom);
  const canRedo = useAtomValue(canRedoAtom);
  const undo = useSetAtom(undoAtom);
  const redo = useSetAtom(redoAtom);
  const [frameRate, setFrameRate] = useAtom(frameRateAtom);
  const items = new Set(useAtomValue(toolbarItemsAtom));
  const show = (item: ToolbarItem) => items.has(item);

  return (
    <Group
      className="editor-toolbar"
      gap="xs"
      wrap="wrap"
      role="group"
      aria-label="Editor controls"
    >
      {show("openMedia") && (
        <>
          <FileButton
            onChange={(file) => void media.openMedia(file)}
            accept={MEDIA_ACCEPT}
          >
            {(props) => (
              <Button
                {...props}
                variant="filled"
                leftSection={<FolderOpen size={16} aria-hidden="true" />}
              >
                Open media
              </Button>
            )}
          </FileButton>
        </>
      )}
      {show("undoRedo") && (
        <>
          <IconButton
            label="Undo"
            shortcut={hotkey("edit.undo")}
            icon={Undo2}
            disabled={!canUndo}
            onClick={() => undo()}
          />
          <IconButton
            label="Redo"
            shortcut={hotkey("edit.redo")}
            icon={Redo2}
            disabled={!canRedo}
            onClick={() => redo()}
          />
        </>
      )}
      {show("zoom") && (
        <>
          <IconButton
            label="Zoom out"
            shortcut={hotkey("view.zoomOut")}
            icon={ZoomOut}
            onClick={() => timeline.zoomBy(1 / 1.25)}
          />
          <IconButton
            label="Zoom in"
            shortcut={hotkey("view.zoomIn")}
            icon={ZoomIn}
            onClick={() => timeline.zoomBy(1.25)}
          />
        </>
      )}
      {show("frameRate") && (
        <>
          <NumberField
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
        </>
      )}
      {show("add") && (
        <>
          <IconButton
            label="Add subtitle"
            icon={Plus}
            variant="filled"
            onClick={editing.addSubtitle}
          />
        </>
      )}
      {show("duplicate") && (
        <>
          <IconButton
            label="Duplicate"
            shortcut={hotkey("edit.duplicate")}
            icon={CopyPlus}
            disabled={editing.selectedIds.length === 0}
            onClick={editing.duplicateSelection}
          />
        </>
      )}
      {show("clipboard") && (
        <>
          <IconButton
            label="Copy"
            shortcut={hotkey("edit.copy")}
            icon={Copy}
            disabled={editing.selectedIds.length === 0}
            onClick={() => void editing.copySelection()}
          />
          <IconButton
            label="Cut"
            shortcut={hotkey("edit.cut")}
            icon={Scissors}
            disabled={editing.selectedIds.length === 0}
            onClick={() => void editing.cutSelection()}
          />
          <IconButton
            label="Paste"
            shortcut={hotkey("edit.paste")}
            icon={ClipboardPaste}
            onClick={() => void editing.pasteFromClipboard()}
          />
        </>
      )}
      {show("splitJoin") && (
        <>
          <IconButton
            label="Split at playhead"
            shortcut={hotkey("subtitle.split")}
            icon={SplitSquareHorizontal}
            disabled={editing.activeItem === null}
            onClick={editing.splitAtPlayhead}
          />
          <IconButton
            label="Join selected"
            shortcut={hotkey("edit.join")}
            icon={Merge}
            disabled={editing.selectedIds.length < 2}
            onClick={editing.joinSelection}
          />
        </>
      )}
      {show("delete") && (
        <>
          <IconButton
            label="Delete"
            shortcut={hotkey("edit.delete")}
            icon={Trash2}
            variant="filled"
            color="red"
            disabled={editing.selectedIds.length === 0}
            onClick={() => void editing.deleteSelection()}
          />
        </>
      )}
      {show("selection") && (
        <>
          <Text size="xs" c="dimmed">
            {editing.selectedIds.length} subtitle(s) selected.
          </Text>
        </>
      )}
    </Group>
  );
};
