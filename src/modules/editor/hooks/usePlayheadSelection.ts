import { useAtomValue, useStore } from "jotai";
import { useEffect } from "react";
import { scriptAtom } from "@/modules/ass/state/script";
import { playheadSelectionAtom } from "@/modules/settings/state/preferences";
import { subtitlesAtTime } from "@/modules/subtitles/utils/subtitles";
import {
  getPlayheadMs,
  subscribePlayhead,
} from "@/modules/timeline/state/playhead";
import { selectedIdsAtom } from "@/state/ui";

/**
 * In "follow" mode, selects the subtitle under the playhead as playback or seeking moves it.
 * The selection is left alone in gaps, and a selected line that already covers the playhead stays selected.
 */
export const usePlayheadSelection = () => {
  const store = useStore();
  const mode = useAtomValue(playheadSelectionAtom);

  useEffect(() => {
    if (mode !== "follow") return;
    const update = () => {
      const covering = subtitlesAtTime(
        store.get(scriptAtom).events,
        getPlayheadMs(),
      );
      if (covering.length === 0) return;
      const selected = store.get(selectedIdsAtom);
      if (covering.some((event) => selected.includes(event.id))) return;
      store.set(selectedIdsAtom, [covering[0].id]);
    };
    update();
    return subscribePlayhead(update);
  }, [mode, store]);
};
