import { createStore } from "jotai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { frameRateAtom } from "@/modules/timeline/state/frameRate";
import { dialogAtom, revealAtom, selectedIdsAtom } from "@/state/ui";
import { pendingMediaFileAtom } from "@/modules/media/state/media";
import { assFileAtom } from "@/modules/ass/state/assFile";
import {
  canRedoAtom,
  canUndoAtom,
  editScriptAtom,
  importScriptAtom,
  isDirtyAtom,
  newScriptAtom,
  redoAtom,
  saveProjectAtom,
  scriptAtom,
  undoAtom,
} from "@/modules/ass/state/script";
import { createEmptyScript, serializeAss } from "@/modules/ass/utils/ass";
import { PROJECT_KEY } from "@/modules/ass/utils/projectStorage";
import { STYLE_LIBRARY_KEY } from "@/modules/styles/utils/styleLibrary";
import type { AssScript, SubtitleItem } from "@/modules/ass/utils/types";

const subtitle = (id: string, text: string): SubtitleItem =>
  ({ id, start: 0, end: 1000, text }) as SubtitleItem;

const withEvents = (script: AssScript, events: SubtitleItem[]): AssScript => ({
  ...script,
  events,
});

const newStore = () => createStore();

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("script state", () => {
  it("tracks undo and redo history for edits", () => {
    const store = newStore();
    const original = store.get(scriptAtom);
    const first = withEvents(original, [subtitle("1", "one")]);
    const second = withEvents(original, [subtitle("1", "two")]);

    store.set(scriptAtom, first);
    store.set(scriptAtom, second);
    expect(store.get(canUndoAtom)).toBe(true);

    store.set(undoAtom);
    expect(store.get(scriptAtom)).toBe(first);
    store.set(redoAtom);
    expect(store.get(scriptAtom)).toBe(second);
    expect(store.get(canRedoAtom)).toBe(false);
  });

  it("merges edits that share a coalesce key into one undo step", () => {
    const store = newStore();
    const original = store.get(scriptAtom);

    store.set(
      editScriptAtom,
      withEvents(original, [subtitle("1", "a")]),
      "drag",
    );
    store.set(
      editScriptAtom,
      withEvents(original, [subtitle("1", "b")]),
      "drag",
    );
    store.set(undoAtom);

    expect(store.get(scriptAtom)).toBe(original);
    expect(store.get(canUndoAtom)).toBe(false);
  });

  it("is dirty after an edit until the project is saved", () => {
    const store = newStore();
    expect(store.get(isDirtyAtom)).toBe(false);

    store.set(
      scriptAtom,
      withEvents(store.get(scriptAtom), [subtitle("1", "x")]),
    );
    expect(store.get(isDirtyAtom)).toBe(true);

    expect(store.set(saveProjectAtom)).toBe(true);
    expect(store.get(isDirtyAtom)).toBe(false);
    expect(localStorage.getItem(PROJECT_KEY)).toContain("x");
  });

  it("stays dirty and reports failure when browser storage rejects the project", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    const store = newStore();
    store.set(
      scriptAtom,
      withEvents(store.get(scriptAtom), [subtitle("1", "x")]),
    );

    expect(store.set(saveProjectAtom)).toBe(false);
    expect(store.get(isDirtyAtom)).toBe(true);
  });

  it("imports and starts new scripts as undoable changes, keeping the style library", () => {
    const store = newStore();
    const imported = withEvents(store.get(scriptAtom), [subtitle("9", "in")]);
    store.set(importScriptAtom, imported);
    expect(store.get(scriptAtom).events).toEqual(imported.events);

    const styles = store.get(scriptAtom).styles;
    store.set(newScriptAtom);
    expect(store.get(scriptAtom).events).toEqual([]);
    expect(store.get(scriptAtom).styles).toBe(styles);

    store.set(undoAtom);
    expect(store.get(scriptAtom).events).toEqual(imported.events);
  });

  it("saves the style library when an edit changes the styles", () => {
    const store = newStore();
    const present = store.get(scriptAtom);
    store.set(scriptAtom, {
      ...present,
      styles: structuredClone(present.styles),
    });
    expect(localStorage.getItem(STYLE_LIBRARY_KEY)).not.toBeNull();
  });

  it("starts from the saved project in storage when the module loads", async () => {
    const saved = {
      ...createEmptyScript(),
      info: { ...createEmptyScript().info, Title: "From storage" },
    };
    localStorage.setItem(PROJECT_KEY, serializeAss(saved));
    vi.resetModules();

    const fresh = await import("@/modules/ass/state/script");
    const store = newStore();
    expect(store.get(fresh.scriptAtom).info.Title).toBe("From storage");
  });
});

describe("ui, media, file and frame rate state", () => {
  it("keeps dialog, selection, reveal, pending media and file target state", () => {
    const store = newStore();
    store.set(dialogAtom, "find");
    store.set(selectedIdsAtom, ["1", "2"]);
    store.set(revealAtom, { id: "2" });
    const file = new File(["data"], "clip.mp4");
    store.set(pendingMediaFileAtom, file);
    store.set(assFileAtom, { kind: "path", path: "/x/y.ass" });

    expect(store.get(dialogAtom)).toBe("find");
    expect(store.get(selectedIdsAtom)).toEqual(["1", "2"]);
    expect(store.get(revealAtom)).toEqual({ id: "2" });
    expect(store.get(pendingMediaFileAtom)).toBe(file);
    expect(store.get(assFileAtom)).toEqual({ kind: "path", path: "/x/y.ass" });
  });

  it("defaults to 23.976 fps and persists the frame rate to storage", () => {
    const store = newStore();
    expect(store.get(frameRateAtom)).toBe(23.976);

    store.set(frameRateAtom, 25);
    expect(localStorage.getItem("editor.frameRate")).toBe("25");
  });
});
