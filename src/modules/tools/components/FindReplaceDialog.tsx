import { useAtom, useSetAtom } from "jotai";
import { scriptAtom } from "@/modules/ass/state/script";
import { revealAtom, selectedIdsAtom } from "@/state/ui";
import { FindReplaceForm } from "./FindReplaceForm";

export const FindReplaceDialog = () => {
  const [script, setScript] = useAtom(scriptAtom);
  const [selectedIds, setSelectedIds] = useAtom(selectedIdsAtom);
  const setReveal = useSetAtom(revealAtom);
  const activeId = selectedIds[selectedIds.length - 1] ?? null;
  return (
    <FindReplaceForm
      events={script.events}
      selectedIds={selectedIds}
      activeId={activeId}
      onSelect={(id) => {
        setSelectedIds([id]);
        setReveal({ id });
      }}
      onReplace={(events) => setScript((s) => ({ ...s, events }))}
    />
  );
};
