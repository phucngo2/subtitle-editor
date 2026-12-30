import { render, waitFor } from "@testing-library/react";
import { createStore, Provider } from "jotai";
import { describe, expect, it, vi } from "vitest";
import App from "@/App";
import { saveProjectAtom, scriptAtom } from "@/modules/ass/state/script";
import { createEmptyScript, createSubtitleItem } from "@/modules/ass/utils/ass";

vi.mock("@/modules/editor/components/EditorScreen", () => ({
  EditorScreen: () => null,
}));

const dispatchBeforeUnload = () => {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event;
};

describe("quitting with unsaved changes", () => {
  it("warns before unload only while the document is dirty and clears the warning after a save", async () => {
    const store = createStore();
    render(
      <Provider store={store}>
        <App />
      </Provider>,
    );
    expect(dispatchBeforeUnload().defaultPrevented).toBe(false);

    store.set(scriptAtom, {
      ...createEmptyScript(),
      events: [
        createSubtitleItem({ id: "a", start: 0, end: 1000, text: "Hi" }),
      ],
    });
    await waitFor(() => expect(document.title).toBe("• Subtitle Editor"));
    expect(dispatchBeforeUnload().defaultPrevented).toBe(true);

    store.set(saveProjectAtom);
    await waitFor(() => expect(document.title).toBe("Subtitle Editor"));
    expect(dispatchBeforeUnload().defaultPrevented).toBe(false);
  });
});
