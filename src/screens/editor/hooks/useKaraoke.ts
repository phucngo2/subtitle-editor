import { useEffect, useRef, useState } from "react";
import { getPlayheadMs } from "../../../state/playhead";
import {
  buildKaraokeText,
  splitKaraokeSyllables,
  syllableDurationsMs,
  type KaraokeSplit,
  type KaraokeTag,
} from "../../../utils/editor/karaoke";
import { notify } from "../../../utils/notify";
import type { MediaPlayback } from "./useMediaPlayback";
import type { SubtitleEditing } from "./useSubtitleEditing";

export type KaraokeSession = {
  itemId: string;
  split: KaraokeSplit;
  lineStartMs: number;
  /** Time of each press of Space. Mark `i` ends syllable `i`. */
  marks: number[];
};

type UseKaraokeArgs = {
  media: MediaPlayback;
  editing: SubtitleEditing;
};

/** Text fields and dialogs keep their own keys. Checkboxes, radios and buttons do not, so timing works after picking a tag. */
const isTypingTarget = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLElement)) return false;
  if (target.closest('[role="dialog"]')) return true;
  if (target.isContentEditable || target.tagName === "TEXTAREA") return true;
  if (target.tagName === "INPUT") {
    return !["radio", "checkbox", "button"].includes(
      (target as HTMLInputElement).type,
    );
  }
  return false;
};

/**
 * Karaoke timing, as in Aegisub's karaoke mode. The line plays from its start, Space marks the end of
 * each syllable, Backspace removes the last mark, Enter writes the \k tags and Esc cancels.
 */
export const useKaraoke = ({ media, editing }: UseKaraokeArgs) => {
  const [session, setSession] = useState<KaraokeSession | null>(null);
  const [tag, setTagState] = useState<KaraokeTag>("k");
  const sessionRef = useRef<KaraokeSession | null>(null);
  const tagRef = useRef<KaraokeTag>("k");
  const activeId = editing.activeItem?.id ?? null;

  const update = (next: KaraokeSession | null) => {
    sessionRef.current = next;
    setSession(next);
  };

  // The video's own clock is exact. The shared playhead only updates a few times a second.
  const currentMs = (): number => {
    const video = media.mediaRef.current;
    return video && media.mediaUrl ? video.currentTime * 1000 : getPlayheadMs();
  };

  const pause = () => media.mediaRef.current?.pause();

  const cancel = () => {
    if (!sessionRef.current) return;
    update(null);
    pause();
  };

  const start = () => {
    const item = editing.activeItem;
    if (!item || !media.mediaUrl) return;
    const split = splitKaraokeSyllables(item.text);
    if (split.syllables.length === 0) {
      notify("This subtitle has no text to time.");
      return;
    }
    update({
      itemId: item.id,
      split,
      lineStartMs: item.start,
      marks: [],
    });
    media.playSubtitle(item);
  };

  const mark = () => {
    const current = sessionRef.current;
    if (!current || current.marks.length >= current.split.syllables.length) {
      return;
    }
    // Presses never go backwards, so a press before the line start still gives a 0 ms syllable.
    const previous =
      current.marks[current.marks.length - 1] ?? current.lineStartMs;
    update({
      ...current,
      marks: [...current.marks, Math.max(previous, currentMs())],
    });
  };

  const undo = () => {
    const current = sessionRef.current;
    if (!current || current.marks.length === 0) return;
    update({ ...current, marks: current.marks.slice(0, -1) });
  };

  const commit = () => {
    const current = sessionRef.current;
    if (!current) return;
    const total = current.split.syllables.length;
    if (current.marks.length < total) {
      notify(
        `Mark all ${total} syllables before applying (${current.marks.length} done).`,
      );
      return;
    }
    const item = editing.activeItem;
    if (!item || item.id !== current.itemId) {
      cancel();
      return;
    }
    editing.patchActive({
      text: buildKaraokeText(
        current.split,
        syllableDurationsMs(current.lineStartMs, current.marks),
        tagRef.current,
      ),
    });
    update(null);
    pause();
  };

  const setTag = (next: KaraokeTag) => {
    tagRef.current = next;
    setTagState(next);
  };

  // Selecting another subtitle ends the session, since its marks belong to the previous line.
  useEffect(() => {
    if (sessionRef.current && sessionRef.current.itemId !== activeId) {
      sessionRef.current = null;
      setSession(null);
    }
  }, [activeId]);

  // Runs in the capture phase so Space marks syllables instead of toggling playback, and stopPropagation keeps the editor shortcuts from also running.
  const onKeyDown = (e: KeyboardEvent) => {
    if (!sessionRef.current || e.ctrlKey || e.metaKey || e.altKey) return;
    if (isTypingTarget(e.target)) return;
    if (e.key === " ") {
      if (!e.repeat) mark();
    } else if (e.key === "Backspace") undo();
    else if (e.key === "Enter") commit();
    else if (e.key === "Escape") cancel();
    else return;
    e.preventDefault();
    e.stopPropagation();
  };

  const handlerRef = useRef(onKeyDown);
  useEffect(() => {
    handlerRef.current = onKeyDown;
  });

  useEffect(() => {
    const listener = (e: KeyboardEvent) => handlerRef.current(e);
    window.addEventListener("keydown", listener, true);
    return () => window.removeEventListener("keydown", listener, true);
  }, []);

  return {
    session,
    tag,
    setTag,
    canStart: editing.activeItem !== null && media.mediaUrl !== null,
    start,
    mark,
    undo,
    commit,
    cancel,
  };
};

export type Karaoke = ReturnType<typeof useKaraoke>;
