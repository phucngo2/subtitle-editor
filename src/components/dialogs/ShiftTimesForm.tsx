import { Button, Checkbox, Group, Text } from "@mantine/core";
import { DialogContent, DialogFooter, DialogLayout } from "./DialogLayout";
import { useState } from "react";
import { NumberField } from "../NumberField";
import type { SubtitleItem } from "../../utils/ass/types";
import { shiftSubtitles } from "../../utils/editor/subtitles";
import { ScopeField, useScope } from "./ScopeField";

type ShiftTimesFormProps = {
  events: SubtitleItem[];
  selectedIds: string[];
  /** Receives the whole new list so the shift is one undo step. */
  onShift: (events: SubtitleItem[]) => void;
  onClose: () => void;
};

/** Form state lives here so it resets each time the modal opens. */
export const ShiftTimesForm = ({
  events,
  selectedIds,
  onShift,
  onClose,
}: ShiftTimesFormProps) => {
  const [offsetMs, setOffsetMs] = useState(0);
  const [moveStart, setMoveStart] = useState(true);
  const [moveEnd, setMoveEnd] = useState(true);
  const scopeField = useScope(events, selectedIds);
  const ids = scopeField.ids;
  const affected = ids.size;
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
    <DialogLayout>
      <DialogContent>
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
        <ScopeField {...scopeField} />{" "}
        <Text size="sm" c="dimmed">
          {affected} subtitle(s) will be affected.
        </Text>
      </DialogContent>
      <DialogFooter>
        <Button variant="default" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={apply} disabled={!canApply}>
          Apply
        </Button>
      </DialogFooter>
    </DialogLayout>
  );
};
