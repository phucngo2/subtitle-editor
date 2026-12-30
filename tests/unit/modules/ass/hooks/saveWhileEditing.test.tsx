import { createStore, Provider } from "jotai";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSaveDocument } from "@/modules/ass/hooks/useSaveDocument";
import { assFileAtom } from "@/modules/ass/state/assFile";
import { isDirtyAtom, scriptAtom, undoAtom } from "@/modules/ass/state/script";
import { PROJECT_KEY } from "@/modules/ass/utils/projectStorage";
import type { SubtitleItem } from "@/modules/ass/utils/types";
import { useSubtitleEditing } from "@/modules/editor/hooks/useSubtitleEditing";

const mocks = vi.hoisted(() => ({
  save: vi.fn(),
  writeTextFile: vi.fn(),
  loadFileTarget: vi.fn(),
  storeFileTarget: vi.fn(),
  clearFileTarget: vi.fn(),
}));

vi.mock("@tauri-apps/api/core", () => ({ isTauri: () => true }));
vi.mock("@tauri-apps/plugin-dialog", () => ({
  save: mocks.save,
  ask: vi.fn(),
}));
vi.mock("@tauri-apps/plugin-fs", () => ({
  exists: vi.fn().mockResolvedValue(false),
  writeTextFile: mocks.writeTextFile,
}));
vi.mock("@/modules/ass/utils/fileTargetStorage", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/modules/ass/utils/fileTargetStorage")
    >();
  return {
    ...actual,
    loadFileTarget: mocks.loadFileTarget,
    storeFileTarget: mocks.storeFileTarget,
    clearFileTarget: mocks.clearFileTarget,
  };
});

const PATH = "/Users/me/Movies/episode.ass";

const subtitle = (id: string, text: string): SubtitleItem =>
  ({ id, start: 0, end: 1000, text }) as SubtitleItem;

const setup = () => {
  const store = createStore();
  store.set(scriptAtom, (script) => ({
    ...script,
    events: [subtitle("1", "first line")],
  }));
  store.set(assFileAtom, { kind: "path", path: PATH });
  const onStatus = vi.fn();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <Provider store={store}>{children}</Provider>
  );
  const save = renderHook(() => useSaveDocument(onStatus), { wrapper });
  const editing = renderHook(
    () => useSubtitleEditing({ playSubtitle: vi.fn(), playFrom: vi.fn() }),
    { wrapper },
  );
  return { store, onStatus, save, editing };
};

const addLine = (store: ReturnType<typeof createStore>, text: string) =>
  act(() =>
    store.set(scriptAtom, (script) => ({
      ...script,
      events: [...script.events, subtitle(`n-${text}`, text)],
    })),
  );

const editFirstLine = (
  editing: ReturnType<typeof setup>["editing"],
  text: string,
) => act(() => editing.result.current.patchSubtitle("1", { text }));

beforeEach(() => {
  localStorage.clear();
  mocks.writeTextFile.mockResolvedValue(undefined);
  mocks.loadFileTarget.mockResolvedValue(null);
  mocks.storeFileTarget.mockResolvedValue(undefined);
  mocks.clearFileTarget.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("save while subtitles are being edited", () => {
  it("writes the script as it was when Save ran and clears the dirty flag", async () => {
    const { store, save } = setup();
    addLine(store, "before save");
    expect(store.get(isDirtyAtom)).toBe(true);

    await act(() => save.result.current.save());

    const written = mocks.writeTextFile.mock.calls[0][1] as string;
    expect(written).toContain("before save");
    expect(store.get(isDirtyAtom)).toBe(false);
    expect(localStorage.getItem(PROJECT_KEY)).toContain("before save");
  });

  it("marks the document dirty again when an edit follows a save", async () => {
    const { store, save } = setup();
    await act(() => save.result.current.save());
    expect(store.get(isDirtyAtom)).toBe(false);

    addLine(store, "after save");

    expect(store.get(isDirtyAtom)).toBe(true);
  });

  it("returns to clean when undo restores the saved script", async () => {
    const { store, save, editing } = setup();
    await act(() => save.result.current.save());
    await editFirstLine(editing, "after save");
    expect(store.get(isDirtyAtom)).toBe(true);

    act(() => store.set(undoAtom));

    expect(store.get(isDirtyAtom)).toBe(false);
  });

  it("keeps the document dirty when an edit lands while the file is being written", async () => {
    const { store, save, editing } = setup();
    mocks.writeTextFile.mockImplementationOnce(async () => {
      await editFirstLine(editing, "typed during save");
    });

    await act(() => save.result.current.save());

    const written = mocks.writeTextFile.mock.calls[0][1] as string;
    expect(written).not.toContain("typed during save");
    expect(store.get(isDirtyAtom)).toBe(true);
  });
});
