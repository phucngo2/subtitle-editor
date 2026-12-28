/** Maximum number of undo steps kept in memory. */
export const HISTORY_LIMIT = 200;

export type History<T> = {
  past: T[];
  present: T;
  future: T[];
  /** Key of the last committed edit. Edits with the same key merge into one undo step. */
  lastKey: string | null;
};

export const createHistory = <T>(present: T): History<T> => {
  return { past: [], present, future: [], lastKey: null };
};

/**
 * Records `next` as the new present state. Passing the same non-null `key` as the previous
 * commit (for example, every pointer move of one drag) merges into that step instead of
 * adding a new undo entry.
 */
export const commit = <T>(
  history: History<T>,
  next: T,
  key: string | null = null,
  limit = HISTORY_LIMIT,
): History<T> => {
  if (key !== null && key === history.lastKey) {
    return { ...history, past: history.past.slice(-limit), present: next };
  }
  const past = [...history.past, history.present];
  return {
    past: past.length > limit ? past.slice(past.length - limit) : past,
    present: next,
    future: [],
    lastKey: key,
  };
};

export const undo = <T>(history: History<T>): History<T> => {
  if (history.past.length === 0) return history;
  const previous = history.past[history.past.length - 1];
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
    lastKey: null,
  };
};

export const redo = <T>(history: History<T>): History<T> => {
  if (history.future.length === 0) return history;
  const [next, ...rest] = history.future;
  return {
    past: [...history.past, history.present],
    present: next,
    future: rest,
    lastKey: null,
  };
};
