import { Button, Slider, Stack, Switch, Text } from "@mantine/core";
import {
  DialogContent,
  DialogFooter,
  DialogLayout,
} from "@/components/DialogLayout";
import { useState } from "react";
import { NumberField } from "@/components/NumberField";
import type { SubtitleItem } from "@/modules/ass/utils/types";
import { applyLeadInOut } from "@/modules/subtitles/utils/subtitles";
import { useAtomValue } from "jotai";
import { leadInAtom, leadOutAtom } from "@/modules/settings/state/preferences";
import { makeAdjacentContinuous } from "@/modules/tools/utils/timingPostProcess";
import { ScopeField, useScope } from "@/components/ScopeField";

type TimingPostProcessFormProps = {
  events: SubtitleItem[];
  selectedIds: string[];
  /** Receives the whole new list so all steps are one undo step. */
  onApply: (events: SubtitleItem[]) => void;
  onClose: () => void;
};

/** Form state lives here so it resets each time the modal opens. */
export const TimingPostProcessForm = ({
  events,
  selectedIds,
  onApply,
  onClose,
}: TimingPostProcessFormProps) => {
  const defaultLeadIn = useAtomValue(leadInAtom);
  const defaultLeadOut = useAtomValue(leadOutAtom);
  const [leadInMs, setLeadInMs] = useState(defaultLeadIn);
  const [leadOutMs, setLeadOutMs] = useState(defaultLeadOut);
  const [makeContinuous, setMakeContinuous] = useState(false);
  const [gapMs, setGapMs] = useState(500);
  const [bias, setBias] = useState(50);
  const scopeField = useScope(events, selectedIds);
  const ids = scopeField.ids;
  const affected = ids.size;
  const hasLead = leadInMs > 0 || leadOutMs > 0;
  const canApply = (hasLead || makeContinuous) && affected > 0;

  const apply = () => {
    let next = hasLead
      ? applyLeadInOut(events, ids, leadInMs, leadOutMs)
      : events;
    if (makeContinuous) {
      next = makeAdjacentContinuous(next, ids, gapMs, bias / 100);
    }
    onApply(next);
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
        <Switch
          label="Make adjacent subtitles continuous"
          description="Closes small gaps between consecutive selected subtitles so they touch."
          checked={makeContinuous}
          onChange={(event) => setMakeContinuous(event.currentTarget.checked)}
        />
        {makeContinuous && (
          <>
            <NumberField
              label="Maximum gap"
              description="Only gaps up to this length are closed."
              value={gapMs}
              onChange={(value) => setGapMs(Math.max(0, Number(value) || 0))}
              suffix=" ms"
              allowDecimal={false}
              step={100}
            />
            <Stack gap={4}>
              <Text size="sm" fw={500}>
                Boundary position: {bias}%
              </Text>
              <Text size="xs" c="dimmed">
                0% pulls the next subtitle back, 100% extends the previous one.
              </Text>
              <Slider
                value={bias}
                onChange={setBias}
                min={0}
                max={100}
                step={5}
                aria-label="Boundary position"
              />
            </Stack>
          </>
        )}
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
