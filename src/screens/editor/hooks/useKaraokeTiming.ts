import { useAtom, useAtomValue, useSetAtom, useStore } from "jotai";
import { karaokeTimingAtom } from "../../../state/karaokeTiming";
import { getPlayheadMs } from "../../../state/playhead";
import { scriptAtom } from "../../../state/script";
import { selectedIdsAtom } from "../../../state/ui";
import {
  applyKaraokeTimes,
  joinKaraokeAt,
  markKaraokeSyllable,
  splitKaraokeAt,
  splitSyllables,
  startKaraokeTiming,
} from "../../../utils/editor/karaoke";
import { notify } from "../../../utils/notify";
import type { MediaPlayback } from "./useMediaPlayback";

/** Karaoke timing session: play the audio and mark where each syllable ends. */
export const useKaraokeTiming = (media: MediaPlayback) => {
  const [timing, setTiming] = useAtom(karaokeTimingAtom);
  const selectedIds = useAtomValue(selectedIdsAtom);
  const store = useStore();
  const setScript = useSetAtom(scriptAtom);

  /** Starts timing the one selected subtitle. */
  const start = () => {
    if (store.get(karaokeTimingAtom) || !media.mediaUrl) return;
    const ids = store.get(selectedIdsAtom);
    const event =
      ids.length === 1
        ? store.get(scriptAtom).events.find((item) => item.id === ids[0])
        : undefined;
    if (!event) return;
    if (splitSyllables(event.text).length === 0) {
      notify("This subtitle has no text to time.");
      return;
    }
    setTiming(startKaraokeTiming(event));
  };

  /** Reads the video time directly, since the shared playhead only updates about four times per second. */
  const currentMs = (): number => {
    const video = media.mediaRef.current;
    return video && media.mediaUrl ? video.currentTime * 1000 : getPlayheadMs();
  };

  const mark = () => {
    const session = store.get(karaokeTimingAtom);
    if (!session || !media.mediaUrl) return;
    setTiming(markKaraokeSyllable(session, currentMs() - session.start));
  };

  const undo = () => {
    const session = store.get(karaokeTimingAtom);
    if (!session || session.ends.length === 0) return;
    setTiming({ ...session, ends: session.ends.slice(0, -1) });
  };

  /** Adds a split before the clicked character. Only allowed before timing starts. */
  const splitAt = (unit: number) => {
    const session = store.get(karaokeTimingAtom);
    if (session) setTiming(splitKaraokeAt(session, unit));
  };

  /** Removes the split before the clicked character. Only allowed before timing starts. */
  const joinAt = (unit: number) => {
    const session = store.get(karaokeTimingAtom);
    if (session) setTiming(joinKaraokeAt(session, unit));
  };

  const apply = () => {
    const session = store.get(karaokeTimingAtom);
    if (!session) return;
    const event = store
      .get(scriptAtom)
      .events.find((item) => item.id === session.id);
    setTiming(null);
    if (!event || event.text !== session.text) {
      notify("The subtitle changed while timing. Start karaoke timing again.");
      return;
    }
    setScript((s) => ({
      ...s,
      events: s.events.map((item) =>
        item.id === session.id
          ? {
              ...item,
              text: applyKaraokeTimes(item.text, session.ends, session.splits),
            }
          : item,
      ),
    }));
  };

  const cancel = () => setTiming(null);

  const playFromStart = () => {
    if (timing) media.playFrom(timing.start);
  };

  return {
    timing,
    /** Timing needs loaded media and exactly one selected subtitle. */
    canStart: media.mediaUrl !== null && selectedIds.length === 1,
    canMark: media.mediaUrl !== null,
    start,
    mark,
    undo,
    splitAt,
    joinAt,
    apply,
    cancel,
    playFromStart,
  };
};

export type KaraokeTimingControls = ReturnType<typeof useKaraokeTiming>;
