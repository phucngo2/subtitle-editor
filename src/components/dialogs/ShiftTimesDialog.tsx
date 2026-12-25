import {
  Button,
  Checkbox,
  Group,
  SegmentedControl,
  Stack,
  Text,
} from "@mantine/core";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { useState } from "react";
import { NumberField } from "../NumberField";
import { scriptAtom } from "../../state/script";
import { dialogAtom, selectedIdsAtom } from "../../state/ui";
import type { SubtitleItem } from "../../utils/ass/types";
import { shiftSubtitles } from "../../utils/editor/subtitles";

type ShiftTimesFormProps = {
  events: SubtitleItem[];
  selectedIds: string[];
  /** Receives the whole new list so the shift is one undo step. */
  onShift: (events: SubtitleItem[]) => void;
  onClose: () => void;
};

/** Form state lives here so it resets each time the modal opens. */
const ShiftTimesForm = ({
  events,
  selectedIds,
  onShift,
  onClose,
}: ShiftTimesFormProps) => {
  const [offsetMs, setOffsetMs] = useState(0);
  const [moveStart, setMoveStart] = useState(true);
  const [moveEnd, setMoveEnd] = useState(true);
  // The scope is fixed to the selection at open, like the Find & replace dialog.
  const [selectionScope] = useState(() => new Set(selectedIds));
  const [scopeMode, setScopeMode] = useState<"all" | "selected">(
    selectedIds.length > 0 ? "selected" : "all",
  );

  const ids = scopeMode === "selected" ? selectionScope : null;
  const affected = ids
    ? events.filter((event) => ids.has(event.id)).length
    : events.length;
  const canApply = offsetMs !== 0 && (moveStart || moveEnd) && affected > 0;

  const apply = () => {
    onShift(
      shiftSubtitles(events, ids, offsetMs, {
        start: moveStart,
        end: moveEnd,
      }),
    );
    onClose();
  };

  return (
    <Stack gap="md" className="dialog-content">
      <NumberField
        label="Offset"
        description="Negative values move subtitles earlier."
        value={offsetMs}
        onChange={(value) => setOffsetMs(Number(value) || 0)}
        suffix=" ms"
        allowNegative
        allowDecimal={false}
        step={100}
        data-autofocus
      />
      <Group gap="md">
        <Checkbox
          label="Start"
          checked={moveStart}
          onChange={(e) => setMoveStart(e.currentTarget.checked)}
        />
        <Checkbox
          label="End"
          checked={moveEnd}
          onChange={(e) => setMoveEnd(e.currentTarget.checked)}
        />
      </Group>
      <SegmentedControl
        value={scopeMode}
        onChange={(value) => setScopeMode(value as "all" | "selected")}
        data={[
          { value: "all", label: "All subtitles" },
          {
            value: "selected",
            label: "Selected",
            disabled: selectionScope.size === 0,
          },
        ]}
      />
      <Text size="sm" c="dimmed">
        {affected} subtitle(s) will be affected.
      </Text>
      <Group justify="flex-end" gap="xs">
        <Button variant="default" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={apply} disabled={!canApply}>
          Apply
        </Button>
      </Group>
    </Stack>
  );
};

export const ShiftTimesDialog = () => {
  const [script, setScript] = useAtom(scriptAtom);
  const selectedIds = useAtomValue(selectedIdsAtom);
  const setDialog = useSetAtom(dialogAtom);
  return (
    <ShiftTimesForm
      events={script.events}
      selectedIds={selectedIds}
      onShift={(events) => setScript((s) => ({ ...s, events }))}
      onClose={() => setDialog(null)}
    />
  );
};
