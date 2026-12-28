import { useSyncExternalStore } from "react";

/**
 * Playhead position, kept outside React state. It updates about 4 times per second during
 * playback, so only the components that draw it subscribe; the rest of the editor does not re-render.
 */
let playheadMs = 0;
const listeners = new Set<() => void>();

export const getPlayheadMs = (): number => playheadMs;

export const setPlayheadMs = (ms: number): void => {
  if (ms === playheadMs) return;
  playheadMs = ms;
  listeners.forEach((listener) => listener());
};

/** Calls `listener` whenever the playhead moves. Returns the unsubscribe function. */
export const subscribePlayhead = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const usePlayheadMs = (): number =>
  useSyncExternalStore(subscribePlayhead, getPlayheadMs, getPlayheadMs);
