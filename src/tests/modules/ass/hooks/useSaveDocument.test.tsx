import { createStore, Provider } from "jotai";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSaveDocument } from "@/modules/ass/hooks/useSaveDocument";
import { assFileAtom } from "@/modules/ass/state/assFile";
import { scriptAtom } from "@/modules/ass/state/script";
import type { AssFileTarget } from "@/modules/ass/utils/fileTargetStorage";
import type { SubtitleItem } from "@/modules/ass/utils/types";

const mocks = vi.hoisted(() => ({
  isTauri: vi.fn(),
  save: vi.fn(),
  ask: vi.fn(),
  exists: vi.fn(),
  writeTextFile: vi.fn(),
  loadFileTarget: vi.fn(),
  storeFileTarget: vi.fn(),
  clearFileTarget: vi.fn(),
}));

vi.mock("@tauri-apps/api/core", () => ({ isTauri: mocks.isTauri }));
vi.mock("@tauri-apps/plugin-dialog", () => ({
  save: mocks.save,
  ask: mocks.ask,
}));
vi.mock("@tauri-apps/plugin-fs", () => ({
  exists: mocks.exists,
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

const SUBTITLE = {
  id: "1",
  start: 0,
  end: 1000,
  text: "hello",
} as SubtitleItem;

type FakeHandle = {
  name: string;
  createWritable: ReturnType<typeof vi.fn>;
  queryPermission?: ReturnType<typeof vi.fn>;
  requestPermission?: ReturnType<typeof vi.fn>;
  write: ReturnType<typeof vi.fn>;
};

const makeHandle = (overrides: Partial<FakeHandle> = {}): FakeHandle => {
  const write = vi.fn().mockResolvedValue(undefined);
  const close = vi.fn().mockResolvedValue(undefined);
  return {
    name: "lyrics.ass",
    write,
    createWritable: vi.fn().mockResolvedValue({ write, close }),
    ...overrides,
  };
};

const setPicker = (picker: unknown) =>
  Object.assign(window, { showSaveFilePicker: picker });

/** The linked target is set before rendering, as the hook reads it from the render's value. */
const setup = (linked: AssFileTarget | null = null) => {
  const store = createStore();
  store.set(scriptAtom, {
    ...store.get(scriptAtom),
    events: [SUBTITLE],
  });
  store.set(assFileAtom, linked);
  const onStatus = vi.fn();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <Provider store={store}>{children}</Provider>
  );
  const hook = renderHook(() => useSaveDocument(onStatus), { wrapper });
  return { store, onStatus, hook };
};

beforeEach(() => {
  mocks.isTauri.mockReturnValue(false);
  mocks.loadFileTarget.mockResolvedValue(null);
  mocks.storeFileTarget.mockResolvedValue(undefined);
  mocks.clearFileTarget.mockResolvedValue(undefined);
  mocks.writeTextFile.mockResolvedValue(undefined);
  mocks.save.mockResolvedValue(null);
  mocks.exists.mockResolvedValue(false);
  mocks.ask.mockResolvedValue(false);
  localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
  delete (window as Window & { showSaveFilePicker?: unknown })
    .showSaveFilePicker;
});

describe("useSaveDocument in Tauri", () => {
  it("asks for a path on the first Save, writes the file, and links it", async () => {
    mocks.isTauri.mockReturnValue(true);
    mocks.save.mockResolvedValue("/Users/me/Movies/episode 1.ass");
    const { store, hook } = setup();

    await act(() => hook.result.current.save());

    expect(mocks.writeTextFile).toHaveBeenCalledWith(
      "/Users/me/Movies/episode 1.ass",
      expect.stringContaining("hello"),
    );
    expect(store.get(assFileAtom)).toEqual({
      kind: "path",
      path: "/Users/me/Movies/episode 1.ass",
    });
    expect(mocks.storeFileTarget).toHaveBeenCalledWith(store.get(assFileAtom));
  });

  it("does not overwrite an existing file when the user cancels the replace prompt", async () => {
    mocks.isTauri.mockReturnValue(true);
    mocks.save.mockResolvedValue("/Users/me/Movies/episode 1.ass");
    mocks.exists.mockResolvedValue(true);
    mocks.ask.mockResolvedValue(false);
    const { hook } = setup();

    await act(() => hook.result.current.saveAs());

    expect(mocks.ask).toHaveBeenCalled();
    expect(mocks.writeTextFile).not.toHaveBeenCalled();
    expect(mocks.storeFileTarget).not.toHaveBeenCalled();
  });

  it("does nothing when the save dialog is cancelled", async () => {
    mocks.isTauri.mockReturnValue(true);
    mocks.save.mockResolvedValue(null);
    const { store, onStatus, hook } = setup();

    await act(() => hook.result.current.saveAs());

    expect(mocks.writeTextFile).not.toHaveBeenCalled();
    expect(store.get(assFileAtom)).toBeNull();
    expect(onStatus).not.toHaveBeenCalled();
  });

  it("writes to the linked path on Save without asking again", async () => {
    mocks.isTauri.mockReturnValue(true);
    const { onStatus, hook } = setup({
      kind: "path",
      path: "/projects/lyrics.ass",
    });

    await act(() => hook.result.current.save());

    expect(mocks.save).not.toHaveBeenCalled();
    expect(mocks.writeTextFile).toHaveBeenCalledWith(
      "/projects/lyrics.ass",
      expect.any(String),
    );
    expect(onStatus).toHaveBeenCalledWith("Saved lyrics.ass (1 subtitles)");
  });

  it("unlinks the file and reports the error when the write fails", async () => {
    mocks.isTauri.mockReturnValue(true);
    mocks.writeTextFile.mockRejectedValue(new Error("disk full"));
    const { store, onStatus, hook } = setup({ kind: "path", path: "/a/b.ass" });

    await act(() => hook.result.current.save());

    expect(store.get(assFileAtom)).toBeNull();
    expect(mocks.clearFileTarget).toHaveBeenCalled();
    expect(onStatus).toHaveBeenCalledWith("Save failed: disk full");
  });
});

describe("useSaveDocument with the browser file picker", () => {
  it("writes the chosen handle and links it on Save As", async () => {
    const handle = makeHandle();
    const picker = vi.fn().mockResolvedValue(handle);
    setPicker(picker);
    const { store, onStatus, hook } = setup();

    await act(() => hook.result.current.saveAs());

    expect(picker).toHaveBeenCalledWith(
      expect.objectContaining({ suggestedName: "subtitles.ass" }),
    );
    expect(handle.write).toHaveBeenCalledWith(expect.stringContaining("hello"));
    expect(store.get(assFileAtom)).toEqual({ kind: "handle", handle });
    expect(onStatus).toHaveBeenCalledWith("Saved lyrics.ass (1 subtitles)");
  });

  it("treats a cancelled picker as no-op and reports other picker errors", async () => {
    const abort = new DOMException("cancelled", "AbortError");
    setPicker(vi.fn().mockRejectedValue(abort));
    const first = setup();
    await act(() => first.hook.result.current.saveAs());
    expect(first.onStatus).not.toHaveBeenCalled();

    setPicker(vi.fn().mockRejectedValue(new Error("not allowed")));
    const second = setup();
    await act(() => second.hook.result.current.saveAs());
    expect(second.onStatus).toHaveBeenCalledWith("Save As failed: not allowed");
  });

  it("asks for permission again on Save when the stored handle lost it", async () => {
    const handle = makeHandle({
      queryPermission: vi.fn().mockResolvedValue("prompt"),
      requestPermission: vi.fn().mockResolvedValue("granted"),
    });
    const { hook } = setup({
      kind: "handle",
      handle: handle as unknown as FileSystemFileHandle,
    });

    await act(() => hook.result.current.save());

    expect(handle.requestPermission).toHaveBeenCalledWith({
      mode: "readwrite",
    });
    expect(handle.write).toHaveBeenCalled();
  });

  it("opens Save As when write permission is denied on Save", async () => {
    const denied = makeHandle({
      queryPermission: vi.fn().mockResolvedValue("denied"),
      requestPermission: vi.fn().mockResolvedValue("denied"),
    });
    const picked = makeHandle({ name: "new.ass" });
    setPicker(vi.fn().mockResolvedValue(picked));
    const { store, hook } = setup({
      kind: "handle",
      handle: denied as unknown as FileSystemFileHandle,
    });

    await act(() => hook.result.current.save());

    expect(denied.write).not.toHaveBeenCalled();
    expect(picked.write).toHaveBeenCalled();
    expect(store.get(assFileAtom)).toEqual({ kind: "handle", handle: picked });
  });

  it("restores a link stored in IndexedDB on the first Save after reload", async () => {
    const handle = makeHandle();
    mocks.loadFileTarget.mockResolvedValue({ kind: "handle", handle });
    const { store, onStatus, hook } = setup();

    await act(() => hook.result.current.save());

    expect(store.get(assFileAtom)).toEqual({ kind: "handle", handle });
    expect(handle.write).toHaveBeenCalled();
    expect(onStatus).toHaveBeenCalledWith("Saved lyrics.ass (1 subtitles)");
  });
});

describe("useSaveDocument without a file picker", () => {
  it("downloads the file on Save As", async () => {
    const createUrl = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:x");
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
    const { onStatus, hook } = setup();

    await act(() => hook.result.current.saveAs());

    expect(createUrl).toHaveBeenCalledWith(expect.any(Blob));
    expect(click).toHaveBeenCalled();
    expect(onStatus).toHaveBeenCalledWith("Downloaded subtitles.ass");
  });

  it("stores the project and hints at Save As when no file is linked and no picker exists", async () => {
    const { onStatus, hook } = setup();

    await act(() => hook.result.current.save());

    expect(onStatus).toHaveBeenCalledWith(
      "Project saved. Use Save As to download .ass",
    );
  });

  it("reports when browser storage cannot hold the project", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    const { onStatus, hook } = setup();

    await act(() => hook.result.current.save());

    expect(onStatus).toHaveBeenCalledWith(
      "Save failed: browser storage is full or unavailable",
    );
  });

  it("reports the storage warning after a successful download", async () => {
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:x");
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    const { onStatus, hook } = setup();

    await act(() => hook.result.current.saveAs());

    expect(onStatus).toHaveBeenCalledWith(
      "Downloaded subtitles.ass, but the project could not be stored in browser storage",
    );
  });

  it("drops the link on unlinkTarget and clears the stored copy", () => {
    const { store, hook } = setup();
    store.set(assFileAtom, { kind: "path", path: "/a.ass" });

    act(() => hook.result.current.unlinkTarget());

    expect(store.get(assFileAtom)).toBeNull();
    expect(mocks.clearFileTarget).toHaveBeenCalled();
  });
});
