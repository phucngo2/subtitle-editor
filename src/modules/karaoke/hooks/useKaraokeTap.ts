import { useAtom } from "jotai";
import { karaokeTapAtom } from "@/modules/karaoke/state/karaoke";
import type { SubtitleItem } from "@/modules/ass/utils/types";
import {
  applyTapMarks,
  createKaraoke,
  hasKaraoke,
  parseKaraoke,
  serializeKaraoke,
} from "@/modules/karaoke/utils/karaoke";
import type { MediaPlayback } from "@/modules/media/hooks/useMediaPlayback";
import type { SubtitleEditing } from "@/modules/editor/hooks/useSubtitleEditing";

/**
 * Karaoke timing by ear: the line plays and each Mark ends the next syllable at the playhead.
 * Apply writes the durations to the line as one undo step; Cancel leaves it untouched.
 */
export const useKaraokeTap = (
  media: MediaPlayback,
  editing: SubtitleEditing,
) => {
  const [session, setSession] = useAtom(karaokeTapAtom);
  const line =
    (session && editing.events.find((event) => event.id === session.lineId)) ||
    null;

  /** Starts on a line, splitting it at its words first when it has no syllables yet. */
  const start = (item: SubtitleItem) => {
    if (!media.mediaUrl) return;
    if (!hasKaraoke(item.text)) {
      editing.patchSubtitle(item.id, {
        text: serializeKaraoke(
          createKaraoke(item.text, "words", item.end - item.start, true),
        ),
      });
    }
    setSession({ lineId: item.id, endsMs: [] });
    media.playFrom(item.start);
  };

  const mark = () => {
    if (!session || !line) return;
    const count = parseKaraoke(line.text).syllables.length;
    if (session.endsMs.length >= count) return;
    const previous = session.endsMs[session.endsMs.length - 1] ?? 0;
    const ms = Math.min(
      line.end - line.start,
      Math.max(previous, media.currentTimeMs() - line.start),
    );
    setSession({ ...session, endsMs: [...session.endsMs, ms] });
  };

  const undo = () => {
    if (!session || session.endsMs.length === 0) return;
    setSession({ ...session, endsMs: session.endsMs.slice(0, -1) });
  };

  const apply = () => {
    if (session && line) {
      editing.patchSubtitle(line.id, {
        text: serializeKaraoke(
          applyTapMarks(
            parseKaraoke(line.text),
            session.endsMs,
            line.end - line.start,
          ),
        ),
      });
    }
    setSession(null);
  };

  const cancel = () => setSession(null);

  const replay = () => {
    if (line) media.playFrom(line.start);
  };

  return {
    /** The session, or null when none runs or its line was deleted. */
    session: session && line ? session : null,
    start,
    mark,
    undo,
    apply,
    cancel,
    replay,
  };
};

export type KaraokeTap = ReturnType<typeof useKaraokeTap>;
