import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { videoResolutionAtom } from "@/modules/media/state/media";
import { scriptAtom } from "@/modules/ass/state/script";
import { dialogAtom } from "@/state/ui";
import { ResampleForm } from "./ResampleForm";

export const ResampleDialog = () => {
  const [script, setScript] = useAtom(scriptAtom);
  const videoResolution = useAtomValue(videoResolutionAtom);
  const setDialog = useSetAtom(dialogAtom);
  return (
    <ResampleForm
      script={script}
      videoResolution={videoResolution}
      onApply={(next) => setScript(next)}
      onClose={() => setDialog(null)}
    />
  );
};
