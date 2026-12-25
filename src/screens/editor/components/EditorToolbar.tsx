import { Button, FileButton, Group, Text } from "@mantine/core";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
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
import { IconButton } from "../../../components/IconButton";
import { NumberField } from "../../../components/NumberField";
import { frameRateAtom } from "../../../state/frameRate";
import {
  canRedoAtom,
  canUndoAtom,
  redoAtom,
  undoAtom,
} from "../../../state/script";
import type { MediaPlayback } from "../hooks/useMediaPlayback";
import type { SubtitleEditing } from "../hooks/useSubtitleEditing";
import type { Timeline } from "../hooks/useTimeline";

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
  const canUndo = useAtomValue(canUndoAtom);
  const canRedo = useAtomValue(canRedoAtom);
  const undo = useSetAtom(undoAtom);
  const redo = useSetAtom(redoAtom);
  const [frameRate, setFrameRate] = useAtom(frameRateAtom);

  return (
    <Group
      className="editor-toolbar"
      gap="xs"
      wrap="wrap"
      role="group"
      aria-label="Editor controls"
    >
      <FileButton
        onChange={(file) => void media.openMedia(file)}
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
        onClick={() => timeline.zoomBy(1 / 1.25)}
      />
      <IconButton
        label="Zoom in"
        icon={ZoomIn}
        onClick={() => timeline.zoomBy(1.25)}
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
        onClick={editing.addSubtitle}
      />
      <IconButton
        label="Copy"
        icon={Copy}
        disabled={editing.selectedIds.length === 0}
        onClick={() => void editing.copySelection()}
      />
      <IconButton
        label="Cut"
        icon={Scissors}
        disabled={editing.selectedIds.length === 0}
        onClick={() => void editing.cutSelection()}
      />
      <IconButton
        label="Paste"
        icon={ClipboardPaste}
        onClick={() => void editing.pasteFromClipboard()}
      />
      <IconButton
        label="Delete (Ctrl/Cmd + Delete)"
        icon={Trash2}
        color="red"
        disabled={editing.selectedIds.length === 0}
        onClick={editing.deleteSelection}
      />
      <Text size="xs" c="dimmed">
        {editing.selectedIds.length} subtitle(s) selected.
      </Text>
    </Group>
  );
};
