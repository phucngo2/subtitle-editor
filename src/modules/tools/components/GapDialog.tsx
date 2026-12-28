import { Button, SegmentedControl, Text } from "@mantine/core";
import { useAtomValue, useSetAtom } from "jotai";
import { useState } from "react";
import { scriptAtom } from "@/modules/ass/state/script";
import { dialogAtom, selectedIdsAtom } from "@/state/ui";
import { applyGaps } from "@/modules/subtitles/utils/subtitles";
import { NumberField } from "@/components/NumberField";
import {
  DialogContent,
  DialogFooter,
  DialogLayout,
} from "@/components/DialogLayout";

/** Form state lives here so it resets each time the modal opens. */
export const GapDialog = () => {
  const setScript = useSetAtom(scriptAtom);
  const selectedIds = useAtomValue(selectedIdsAtom);
  const setDialog = useSetAtom(dialogAtom);
  const [gapMs, setGapMs] = useState(500);
  const [mode, setMode] = useState<"insert" | "remove">("insert");
  const selectedSet = new Set(selectedIds);
  const canApply = gapMs > 0 && selectedSet.size > 0;

  const apply = () => {
    setScript((s) => ({
      ...s,
      events: applyGaps(s.events, selectedSet, gapMs, mode),
    }));
    setDialog(null);
  };

  return (
    <DialogLayout>
      <DialogContent>
        <SegmentedControl
          fullWidth
          value={mode}
          onChange={(value) => setMode(value as "insert" | "remove")}
          data={[
            { value: "insert", label: "Insert gap" },
            { value: "remove", label: "Remove gap" },
          ]}
        />
        <NumberField
          label="Gap"
          description={
            mode === "insert"
              ? "Each selected subtitle after the first moves later by this amount, adding a gap before it."
              : "Each selected subtitle after the first moves earlier by this amount. It never overlaps the subtitle before it."
          }
          value={gapMs}
          onChange={(value) => setGapMs(Math.max(0, Number(value) || 0))}
          suffix=" ms"
          allowDecimal={false}
          step={100}
          data-autofocus
        />
        <Text size="sm" c="dimmed">
          {selectedSet.size === 0
            ? "Select subtitles to apply the gap to."
            : `${selectedSet.size} selected subtitle(s) will be affected.`}
        </Text>
      </DialogContent>
      <DialogFooter>
        <Button variant="default" onClick={() => setDialog(null)}>
          Cancel
        </Button>
        <Button onClick={apply} disabled={!canApply}>
          Apply
        </Button>
      </DialogFooter>
    </DialogLayout>
  );
};
