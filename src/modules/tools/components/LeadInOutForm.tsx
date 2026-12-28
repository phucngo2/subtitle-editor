import { Button, Text } from "@mantine/core";
import {
  DialogContent,
  DialogFooter,
  DialogLayout,
} from "@/components/DialogLayout";
import { useState } from "react";
import { NumberField } from "@/components/NumberField";
import type { SubtitleItem } from "@/modules/ass/utils/types";
import { applyLeadInOut } from "@/modules/subtitles/utils/subtitles";
import { ScopeField, useScope } from "@/components/ScopeField";
import { useAtomValue } from "jotai";
import { leadInAtom, leadOutAtom } from "@/modules/settings/state/preferences";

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
  const defaultLeadIn = useAtomValue(leadInAtom);
  const defaultLeadOut = useAtomValue(leadOutAtom);
  const [leadInMs, setLeadInMs] = useState(defaultLeadIn);
  const [leadOutMs, setLeadOutMs] = useState(defaultLeadOut);
  const scopeField = useScope(events, selectedIds);
  const ids = scopeField.ids;
  const affected = ids.size;
  const canApply = (leadInMs > 0 || leadOutMs > 0) && affected > 0;

  const apply = () => {
    onApply(applyLeadInOut(events, ids, leadInMs, leadOutMs));
    onClose();
  };

  return (
    <DialogLayout>
      <DialogContent>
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
