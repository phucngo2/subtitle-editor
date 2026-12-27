import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { karaokeTimingAtom } from "../../state/karaokeTiming";
import { scriptAtom } from "../../state/script";
import { dialogAtom, selectedIdsAtom } from "../../state/ui";
import { startKaraokeTiming } from "../../utils/editor/karaoke";
import { KaraokeForm } from "./KaraokeForm";

export const KaraokeDialog = () => {
  const [script, setScript] = useAtom(scriptAtom);
  const selectedIds = useAtomValue(selectedIdsAtom);
  const setDialog = useSetAtom(dialogAtom);
  const setTiming = useSetAtom(karaokeTimingAtom);
  return (
    <KaraokeForm
      events={script.events}
      selectedIds={selectedIds}
      onApply={(events) => setScript((s) => ({ ...s, events }))}
      onStartTiming={(event) => setTiming(startKaraokeTiming(event))}
      onClose={() => setDialog(null)}
    />
  );
};
