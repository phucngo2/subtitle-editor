import { renderHook } from "@testing-library/react";
import { createStore, Provider } from "jotai";
import { createElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { usePlayheadSelection } from "@/modules/editor/hooks/usePlayheadSelection";
import { scriptAtom } from "@/modules/ass/state/script";
import { createEmptyScript, createSubtitleItem } from "@/modules/ass/utils/ass";
import { playheadSelectionAtom } from "@/modules/settings/state/preferences";
import { setPlayheadMs } from "@/modules/timeline/state/playhead";
import { selectedIdsAtom } from "@/state/ui";

const item = (id: string, start: number, end: number, comment = false) => ({
  ...createSubtitleItem({ id, start, end }),
  comment,
});

let store: ReturnType<typeof createStore>;
const wrapper = ({ children }: { children: ReactNode }) =>
  createElement(Provider, { store }, children);

const setup = (mode: "preserve" | "follow", selected: string[] = []) => {
  store = createStore();
  store.set(scriptAtom, {
    ...createEmptyScript(),
    events: [
      item("a", 0, 1000),
      item("note", 1000, 2000, true),
      item("b", 2000, 3000),
      item("overlap", 2500, 4000),
    ],
  });
  store.set(playheadSelectionAtom, mode);
  store.set(selectedIdsAtom, selected);
  renderHook(() => usePlayheadSelection(), { wrapper });
  const selection = () => store.get(selectedIdsAtom);
  return { selection };
};

beforeEach(() => {
  setPlayheadMs(0);
});

describe("usePlayheadSelection", () => {
  it("keeps the selection while the playhead moves in preserve mode", () => {
    const { selection } = setup("preserve", ["a"]);
    setPlayheadMs(2100);
    expect(selection()).toEqual(["a"]);
  });

  it("selects the line under the playhead in follow mode", () => {
    const { selection } = setup("follow");
    setPlayheadMs(500);
    expect(selection()).toEqual(["a"]);
    setPlayheadMs(2100);
    expect(selection()).toEqual(["b"]);
  });

  it("leaves the selection alone in gaps and comment lines", () => {
    const { selection } = setup("follow", ["a"]);
    setPlayheadMs(1500);
    expect(selection()).toEqual(["a"]);
  });

  it("keeps a selected line that already covers the playhead", () => {
    const { selection } = setup("follow");
    store.set(selectedIdsAtom, ["overlap"]);
    setPlayheadMs(2600);
    expect(selection()).toEqual(["overlap"]);
  });
});
