import { createStore, Provider } from "jotai";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSaveDocument } from "@/modules/ass/hooks/useSaveDocument";
import { assFileAtom } from "@/modules/ass/state/assFile";
import { scriptAtom } from "@/modules/ass/state/script";
import { ASS_FILTERS } from "@/modules/ass/config/fileTypes";
import { loadedMediaFileAtom } from "@/modules/media/state/media";
import {
  exportBomAtom,
  exportConfirmOverwriteAtom,
  exportFolderAtom,
  exportLineEndingAtom,
} from "@/modules/settings/state/preferences";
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
  close: ReturnType<typeof vi.fn>;
};

const makeHandle = (overrides: Partial<FakeHandle> = {}): FakeHandle => {
  const write = vi.fn().mockResolvedValue(undefined);
  const close = vi.fn().mockResolvedValue(undefined);
  return {
    name: "lyrics.ass",
    write,
    close,
    createWritable: vi.fn().mockResolvedValue({ write, close }),
    ...overrides,
  };
};

const setPicker = (picker: unknown) =>
  Object.assign(window, { showSaveFilePicker: picker });

type SetupOptions = {
  linked?: AssFileTarget | null;
  bom?: boolean;
  lineEnding?: "lf" | "crlf";
  folder?: string;
  mediaName?: string | null;
  confirmOverwrite?: boolean;
};

const setup = ({
  linked = null,
  bom = false,
  lineEnding = "lf",
  folder = "",
  mediaName = null,
  confirmOverwrite = true,
}: SetupOptions = {}) => {
  const store = createStore();
  store.set(scriptAtom, {
    ...store.get(scriptAtom),
    events: [SUBTITLE],
  });
  store.set(assFileAtom, linked);
  store.set(exportBomAtom, bom);
  store.set(exportLineEndingAtom, lineEnding);
  store.set(exportFolderAtom, folder);
  store.set(exportConfirmOverwriteAtom, confirmOverwrite);
  if (mediaName) {
    store.set(loadedMediaFileAtom, { name: mediaName } as File);
  }
  const onStatus = vi.fn();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <Provider store={store}>{children}</Provider>
  );
  const hook = renderHook(() => useSaveDocument(onStatus), { wrapper });
  return { store, onStatus, hook };
};

beforeEach(() => {
  vi.spyOn(window, "confirm").mockReturnValue(true);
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

describe("useSaveDocument Save As in Tauri", () => {
  it("writes and links the chosen path without a second in-app replace prompt", async () => {
    mocks.isTauri.mockReturnValue(true);
    mocks.save.mockResolvedValue("/Users/me/Movies/episode 1.ass");
    mocks.exists.mockResolvedValue(true);
    const { store, onStatus, hook } = setup();

    await act(() => hook.result.current.saveAs());

    expect(mocks.exists).not.toHaveBeenCalled();
    expect(mocks.ask).not.toHaveBeenCalled();
    expect(mocks.writeTextFile).toHaveBeenCalledWith(
      "/Users/me/Movies/episode 1.ass",
      expect.stringContaining("hello"),
    );
    expect(store.get(assFileAtom)).toEqual({
      kind: "path",
      path: "/Users/me/Movies/episode 1.ass",
    });
    expect(onStatus).toHaveBeenCalledWith("Saved episode 1.ass (1 subtitles)");
  });

  it("does not check for an existing file when the save dialog itself is cancelled", async () => {
    mocks.isTauri.mockReturnValue(true);
    mocks.save.mockResolvedValue(null);
    const { onStatus, hook } = setup();

    await act(() => hook.result.current.saveAs());

    expect(mocks.exists).not.toHaveBeenCalled();
    expect(mocks.ask).not.toHaveBeenCalled();
    expect(onStatus).not.toHaveBeenCalled();
  });

  it("treats an aborted save dialog as a cancel with no status", async () => {
    mocks.isTauri.mockReturnValue(true);
    mocks.save.mockRejectedValue(new DOMException("cancelled", "AbortError"));
    const { onStatus, hook } = setup();

    await act(() => hook.result.current.saveAs());

    expect(onStatus).not.toHaveBeenCalled();
    expect(mocks.writeTextFile).not.toHaveBeenCalled();
  });

  it("reports a non-abort save dialog failure", async () => {
    mocks.isTauri.mockReturnValue(true);
    mocks.save.mockRejectedValue(new Error("dialog crashed"));
    const { onStatus, hook } = setup();

    await act(() => hook.result.current.saveAs());

    expect(onStatus).toHaveBeenCalledWith("Save As failed: dialog crashed");
  });

  it("does not link the file when the Save As write fails", async () => {
    mocks.isTauri.mockReturnValue(true);
    mocks.save.mockResolvedValue("/out/readonly.ass");
    mocks.writeTextFile.mockRejectedValue(new Error("read-only volume"));
    const { store, onStatus, hook } = setup({
      linked: { kind: "path", path: "/projects/old.ass" },
    });
    // Save As on a linked document should not change the link when the write fails.
    await act(() => hook.result.current.saveAs());

    expect(store.get(assFileAtom)).toEqual({
      kind: "path",
      path: "/projects/old.ass",
    });
    expect(mocks.storeFileTarget).not.toHaveBeenCalled();
    expect(mocks.clearFileTarget).not.toHaveBeenCalled();
    expect(onStatus).toHaveBeenCalledWith("Save As failed: read-only volume");
  });

  it("uses the export folder and the media name in the native dialog", async () => {
    mocks.isTauri.mockReturnValue(true);
    const { hook } = setup({
      folder: "C:\\Subs",
      mediaName: "episode 1.mkv",
    });

    await act(() => hook.result.current.saveAs());

    expect(mocks.save).toHaveBeenCalledWith({
      defaultPath: "C:\\Subs\\episode 1.ass",
      filters: ASS_FILTERS,
    });
  });
});

describe("useSaveDocument writes the export encoding", () => {
  it("writes a UTF-8 byte order mark and CRLF line endings when both are set", async () => {
    mocks.isTauri.mockReturnValue(true);
    mocks.save.mockResolvedValue("/out/encoded.ass");
    const { hook } = setup({ bom: true, lineEnding: "crlf" });

    await act(() => hook.result.current.saveAs());

    const content = mocks.writeTextFile.mock.calls[0][1] as string;
    expect(content.startsWith("\uFEFF[Script Info]")).toBe(true);
    expect(content).toContain("\r\n");
    expect(content).not.toMatch(/[^\r]\n/);
  });

  it("writes plain LF text without a byte order mark by default", async () => {
    mocks.isTauri.mockReturnValue(true);
    mocks.save.mockResolvedValue("/out/plain.ass");
    const { hook } = setup();

    await act(() => hook.result.current.saveAs());

    const content = mocks.writeTextFile.mock.calls[0][1] as string;
    expect(content.startsWith("[Script Info]")).toBe(true);
    expect(content).not.toContain("\r");
  });

  it("applies the same encoding on Save to a linked path", async () => {
    mocks.isTauri.mockReturnValue(true);
    const { hook } = setup({
      linked: { kind: "path", path: "/projects/lyrics.ass" },
      bom: true,
      lineEnding: "crlf",
    });

    await act(() => hook.result.current.save());

    const content = mocks.writeTextFile.mock.calls[0][1] as string;
    expect(content.charCodeAt(0)).toBe(0xfeff);
    expect(content).toContain("\r\n");
  });

  it("applies the encoding to a browser file handle as well", async () => {
    const handle = makeHandle();
    setPicker(vi.fn().mockResolvedValue(handle));
    const { hook } = setup({ bom: true, lineEnding: "crlf" });

    await act(() => hook.result.current.saveAs());

    const written = handle.write.mock.calls[0][0] as string;
    expect(written.charCodeAt(0)).toBe(0xfeff);
    expect(written).toContain("\r\n");
    expect(written).not.toMatch(/[^\r]\n/);
  });

  it("closes the browser writable only after the content is written", async () => {
    const order: string[] = [];
    const handle = makeHandle();
    handle.write.mockImplementation(async () => {
      order.push("write");
    });
    handle.close.mockImplementation(async () => {
      order.push("close");
    });
    setPicker(vi.fn().mockResolvedValue(handle));
    const { hook } = setup();

    await act(() => hook.result.current.saveAs());

    expect(order).toEqual(["write", "close"]);
  });
});

describe("useSaveDocument browser write failures", () => {
  it("unlinks a stored handle and reports the error when Save cannot write", async () => {
    const handle = makeHandle();
    handle.write.mockRejectedValue(new Error("file was moved"));
    const { store, onStatus, hook } = setup({
      linked: {
        kind: "handle",
        handle: handle as unknown as FileSystemFileHandle,
      },
    });

    await act(() => hook.result.current.save());

    expect(store.get(assFileAtom)).toBeNull();
    expect(mocks.clearFileTarget).toHaveBeenCalled();
    expect(onStatus).toHaveBeenCalledWith("Save failed: file was moved");
  });

  it("reports a Save As failure when the picked handle cannot open a writable", async () => {
    const handle = makeHandle({
      createWritable: vi.fn().mockRejectedValue(new Error("locked")),
    });
    setPicker(vi.fn().mockResolvedValue(handle));
    const { store, onStatus, hook } = setup();

    await act(() => hook.result.current.saveAs());

    expect(store.get(assFileAtom)).toBeNull();
    expect(mocks.storeFileTarget).not.toHaveBeenCalled();
    expect(onStatus).toHaveBeenCalledWith("Save As failed: locked");
  });

  it("asks before Save replaces an existing linked file when the setting is on", async () => {
    mocks.isTauri.mockReturnValue(true);
    mocks.exists.mockResolvedValue(true);
    mocks.ask.mockResolvedValue(true);
    const { onStatus, hook } = setup({
      linked: { kind: "path", path: "/projects/lyrics.ass" },
    });

    await act(() => hook.result.current.save());

    expect(mocks.ask).toHaveBeenCalledWith(
      "lyrics.ass already exists. Replace it?",
      expect.objectContaining({ okLabel: "Replace" }),
    );
    expect(mocks.writeTextFile).toHaveBeenCalledWith(
      "/projects/lyrics.ass",
      expect.any(String),
    );
    expect(onStatus).toHaveBeenCalledWith(expect.stringMatching(/^Saved /));
  });

  it("leaves the linked file untouched when the user cancels the replace prompt", async () => {
    mocks.isTauri.mockReturnValue(true);
    mocks.exists.mockResolvedValue(true);
    mocks.ask.mockResolvedValue(false);
    const { hook } = setup({
      linked: { kind: "path", path: "/projects/lyrics.ass" },
    });

    await act(() => hook.result.current.save());

    expect(mocks.writeTextFile).not.toHaveBeenCalled();
  });

  it("does not ask on Save when the linked file no longer exists", async () => {
    mocks.isTauri.mockReturnValue(true);
    mocks.exists.mockResolvedValue(false);
    const { hook } = setup({
      linked: { kind: "path", path: "/projects/lyrics.ass" },
    });

    await act(() => hook.result.current.save());

    expect(mocks.ask).not.toHaveBeenCalled();
    expect(mocks.writeTextFile).toHaveBeenCalled();
  });

  it("writes on Save without asking when the setting is off", async () => {
    mocks.isTauri.mockReturnValue(true);
    mocks.exists.mockResolvedValue(true);
    const { hook } = setup({
      linked: { kind: "path", path: "/projects/lyrics.ass" },
      confirmOverwrite: false,
    });

    await act(() => hook.result.current.save());

    expect(mocks.ask).not.toHaveBeenCalled();
    expect(mocks.writeTextFile).toHaveBeenCalled();
  });

  it("uses window.confirm on Save to a browser handle, and writes only when accepted", async () => {
    const confirmSpy = vi.spyOn(window, "confirm");
    const handle = makeHandle();
    confirmSpy.mockReturnValueOnce(false).mockReturnValueOnce(true);
    const { hook } = setup({
      linked: {
        kind: "handle",
        handle: handle as unknown as FileSystemFileHandle,
      },
    });

    await act(() => hook.result.current.save());
    expect(handle.createWritable).not.toHaveBeenCalled();

    await act(() => hook.result.current.save());
    expect(confirmSpy).toHaveBeenCalledWith(
      "lyrics.ass already exists. Replace it?",
    );
    expect(handle.createWritable).toHaveBeenCalledTimes(1);
  });
});
