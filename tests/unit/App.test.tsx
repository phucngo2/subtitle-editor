import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createStore, Provider } from "jotai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "@/App";
import { scriptAtom } from "@/modules/ass/state/script";
import { createEmptyScript, createSubtitleItem } from "@/modules/ass/utils/ass";

vi.mock("@/modules/editor/components/EditorScreen", () => ({
  EditorScreen: () => <div>Editor screen stub</div>,
}));

const renderApp = (store = createStore()) => {
  render(
    <Provider store={store}>
      <App />
    </Provider>,
  );
  return store;
};

describe("App", () => {
  beforeEach(() => {
    document.title = "";
  });

  it("renders the navigation bar and the editor screen", () => {
    renderApp();

    expect(screen.getByText("Subtitle Editor", { selector: "p" })).toBeTruthy();
    expect(screen.getByText("Editor screen stub")).toBeTruthy();
    expect(document.title).toBe("Subtitle Editor");
  });

  it("opens a dialog from the navigation and closes it again", async () => {
    renderApp();

    await userEvent.click(screen.getByRole("button", { name: "Settings" }));
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByRole("heading", { name: /Settings/ }),
    ).toBeTruthy();

    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("marks the tab title and warns before unload while there are unsaved changes", async () => {
    const store = createStore();
    renderApp(store);

    store.set(scriptAtom, {
      ...createEmptyScript(),
      events: [
        createSubtitleItem({ id: "a", start: 0, end: 1000, text: "Hi" }),
      ],
    });

    await waitFor(() => expect(document.title).toBe("• Subtitle Editor"));
    const unload = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(true);
  });
});
