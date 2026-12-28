import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { scriptAtom } from "@/modules/ass/state/script";
import { dialogAtom, selectedIdsAtom } from "@/state/ui";
import { ShiftTimesForm } from "./ShiftTimesForm";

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
