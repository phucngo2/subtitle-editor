import { render, waitFor } from "@testing-library/react";
import { act } from "react";
import { createStore, Provider } from "jotai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "@/App";
import { saveProjectAtom, scriptAtom } from "@/modules/ass/state/script";
import { createEmptyScript, createSubtitleItem } from "@/modules/ass/utils/ass";

const tauri = vi.hoisted(() => ({
  isTauri: vi.fn(() => false),
  onCloseRequested: vi.fn(),
  destroy: vi.fn(),
  ask: vi.fn(),
  listen: vi.fn(async (..._args: unknown[]) => vi.fn()),
  exit: vi.fn(),
}));

vi.mock("@tauri-apps/api/core", () => ({ isTauri: tauri.isTauri }));
vi.mock("@tauri-apps/api/event", () => ({ listen: tauri.listen }));
vi.mock("@tauri-apps/plugin-process", () => ({ exit: tauri.exit }));
vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({
    onCloseRequested: tauri.onCloseRequested,
    destroy: tauri.destroy,
  }),
}));
vi.mock("@tauri-apps/plugin-dialog", () => ({ ask: tauri.ask }));

vi.mock("@/modules/editor/components/EditorScreen", () => ({
  EditorScreen: () => null,
}));

const dispatchBeforeUnload = () => {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event;
};

const dirtyScript = () => ({
  ...createEmptyScript(),
  events: [createSubtitleItem({ id: "a", start: 0, end: 1000, text: "Hi" })],
});

describe("quitting with unsaved changes", () => {
  it("warns before unload only while the document is dirty and clears the warning after a save", async () => {
    const store = createStore();
    render(
      <Provider store={store}>
        <App />
      </Provider>,
    );
    expect(dispatchBeforeUnload().defaultPrevented).toBe(false);

    store.set(scriptAtom, dirtyScript());
    await waitFor(() => expect(document.title).toBe("• Subtitle Editor"));
    expect(dispatchBeforeUnload().defaultPrevented).toBe(true);

    store.set(saveProjectAtom);
    await waitFor(() => expect(document.title).toBe("Subtitle Editor"));
    expect(dispatchBeforeUnload().defaultPrevented).toBe(false);
  });
});

describe("desktop close request with unsaved changes", () => {
  type CloseHandler = (event: { preventDefault: () => void }) => Promise<void>;
  let handler: CloseHandler | undefined;
  const stop = vi.fn();

  beforeEach(() => {
    handler = undefined;
    stop.mockReset();
    tauri.isTauri.mockReturnValue(true);
    tauri.ask.mockReset();
    tauri.destroy.mockReset();
    tauri.onCloseRequested.mockReset();
    tauri.onCloseRequested.mockImplementation(async (fn: CloseHandler) => {
      handler = fn;
      return stop;
    });
  });

  const renderDirty = async () => {
    const store = createStore();
    const view = render(
      <Provider store={store}>
        <App />
      </Provider>,
    );
    await act(async () => {
      store.set(scriptAtom, dirtyScript());
    });
    await waitFor(() => expect(handler).toBeDefined());
    return { store, view };
  };

  it("keeps the window open when the user cancels the prompt", async () => {
    tauri.ask.mockResolvedValue(false);
    await renderDirty();
    const preventDefault = vi.fn();

    await act(() => handler!({ preventDefault }));

    expect(preventDefault).toHaveBeenCalled();
    expect(tauri.ask).toHaveBeenCalled();
    expect(tauri.destroy).not.toHaveBeenCalled();
  });

  it("destroys the window when the user discards the changes", async () => {
    tauri.ask.mockResolvedValue(true);
    await renderDirty();

    await act(() => handler!({ preventDefault: vi.fn() }));

    expect(tauri.destroy).toHaveBeenCalledTimes(1);
  });

  it("does not register a close guard when there are no unsaved changes", async () => {
    const store = createStore();
    render(
      <Provider store={store}>
        <App />
      </Provider>,
    );
    await waitFor(() => expect(document.title).toBe("Subtitle Editor"));

    expect(tauri.onCloseRequested).not.toHaveBeenCalled();
  });

  it("unregisters the close guard when the document is saved", async () => {
    const { store } = await renderDirty();

    await act(async () => {
      store.set(saveProjectAtom);
    });

    await waitFor(() => expect(stop).toHaveBeenCalled());
  });
});

describe("native Quit request with unsaved changes", () => {
  type QuitHandler = () => void;
  let quitHandler: QuitHandler | undefined;

  beforeEach(() => {
    quitHandler = undefined;
    tauri.isTauri.mockReturnValue(true);
    tauri.ask.mockReset();
    tauri.exit.mockReset();
    tauri.listen.mockReset();
    tauri.listen.mockImplementation(async (_event: unknown, fn: unknown) => {
      quitHandler = fn as QuitHandler;
      return vi.fn();
    });
    tauri.onCloseRequested.mockResolvedValue(vi.fn());
  });

  it("asks before exiting when the document has unsaved changes", async () => {
    tauri.ask.mockResolvedValue(false);
    const store = createStore();
    render(
      <Provider store={store}>
        <App />
      </Provider>,
    );
    await act(async () => {
      store.set(scriptAtom, dirtyScript());
    });
    await waitFor(() => expect(quitHandler).toBeDefined());

    await act(async () => quitHandler!());

    expect(tauri.ask).toHaveBeenCalled();
    expect(tauri.exit).not.toHaveBeenCalled();
  });
});
