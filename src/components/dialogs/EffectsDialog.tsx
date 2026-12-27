import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { scriptAtom } from "../../state/script";
import { dialogAtom, selectedIdsAtom } from "../../state/ui";
import { EffectsForm } from "./EffectsForm";

export const EffectsDialog = () => {
  const [script, setScript] = useAtom(scriptAtom);
  const selectedIds = useAtomValue(selectedIdsAtom);
  const setDialog = useSetAtom(dialogAtom);
  return (
    <EffectsForm
      events={script.events}
      selectedIds={selectedIds}
      onApply={(events) => setScript((s) => ({ ...s, events }))}
      onClose={() => setDialog(null)}
    />
  );
};
