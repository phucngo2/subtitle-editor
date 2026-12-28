import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { scriptAtom } from "@/modules/ass/state/script";
import { dialogAtom, selectedIdsAtom } from "@/state/ui";
import { TimingPostProcessForm } from "./TimingPostProcessForm";

export const TimingPostProcessDialog = () => {
  const [script, setScript] = useAtom(scriptAtom);
  const selectedIds = useAtomValue(selectedIdsAtom);
  const setDialog = useSetAtom(dialogAtom);
  return (
    <TimingPostProcessForm
      events={script.events}
      selectedIds={selectedIds}
      onApply={(events) => setScript((s) => ({ ...s, events }))}
      onClose={() => setDialog(null)}
    />
  );
};
