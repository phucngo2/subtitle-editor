import { Button, Group, SegmentedControl, Stack, Text } from "@mantine/core";
import { useState } from "react";
import { NumberField } from "../NumberField";
import type { SubtitleItem } from "../../utils/ass/types";
import { applyLeadInOut } from "../../utils/editor/subtitles";

type LeadInOutFormProps = {
  events: SubtitleItem[];
  selectedIds: string[];
  /** Receives the whole new list so the change is one undo step. */
  onApply: (events: SubtitleItem[]) => void;
  onClose: () => void;
};

/** Form state lives here so it resets each time the modal opens. */
export const LeadInOutForm = ({
  events,
  selectedIds,
  onApply,
  onClose,
}: LeadInOutFormProps) => {
  const [leadInMs, setLeadInMs] = useState(0);
  const [leadOutMs, setLeadOutMs] = useState(0);
  // The scope is fixed to the selection at open, like the Time Shift dialog.
  const [selectionScope] = useState(() => new Set(selectedIds));
  const [scopeMode, setScopeMode] = useState<"all" | "selected">(
    selectedIds.length > 0 ? "selected" : "all",
  );

  const ids =
    scopeMode === "selected"
      ? selectionScope
      : new Set(events.map((event) => event.id));
  const affected = [...ids].length;
  const canApply = (leadInMs > 0 || leadOutMs > 0) && affected > 0;

  const apply = () => {
    onApply(applyLeadInOut(events, ids, leadInMs, leadOutMs));
    onClose();
  };

  return (
    <Stack gap="md" className="dialog-content">
      <NumberField
        label="Lead in"
        description="Extends each subtitle's start earlier by this amount, stopping before the previous subtitle."
        value={leadInMs}
        onChange={(value) => setLeadInMs(Math.max(0, Number(value) || 0))}
        suffix=" ms"
        allowDecimal={false}
        step={100}
        data-autofocus
      />
      <NumberField
        label="Lead out"
        description="Extends each subtitle's end later by this amount, stopping before the next subtitle."
        value={leadOutMs}
        onChange={(value) => setLeadOutMs(Math.max(0, Number(value) || 0))}
        suffix=" ms"
        allowDecimal={false}
        step={100}
      />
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
