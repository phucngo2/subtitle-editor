import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createStore, Provider } from "jotai";
import { describe, expect, it } from "vitest";
import { theme } from "../../config/theme";
import { FindReplaceDialog } from "../../components/dialogs/FindReplaceDialog";
import { scriptAtom } from "../../state/script";
import { revealAtom, selectedIdsAtom } from "../../state/ui";
import { createEmptyScript, createSubtitleItem } from "../../utils/ass/ass";

const seedStore = (selectedIds: string[] = []) => {
  const store = createStore();
  store.set(scriptAtom, {
    ...createEmptyScript(),
    events: [
      createSubtitleItem({ id: "a", start: 0, end: 1000, text: "Hello world" }),
      createSubtitleItem({
        id: "b",
        start: 1000,
        end: 2000,
        text: "hello again",
      }),
      createSubtitleItem({ id: "c", start: 2000, end: 3000, text: "Bye" }),
    ],
  });
  store.set(selectedIdsAtom, selectedIds);
  return store;
};

const renderDialog = (store: ReturnType<typeof createStore>) =>
  render(
    <Provider store={store}>
      <MantineProvider theme={theme}>
        <FindReplaceDialog />
      </MantineProvider>
    </Provider>,
  );

const findInput = () =>
  screen.getByRole("textbox", { name: "Find" }) as HTMLInputElement;
const replaceInput = () =>
  screen.getByRole("textbox", { name: "Replace with" }) as HTMLInputElement;
const texts = (store: ReturnType<typeof createStore>) =>
  store.get(scriptAtom).events.map((event) => event.text);

describe("FindReplaceDialog", () => {
  it("counts case-insensitive matches and selects the first one on Find next", async () => {
    const store = seedStore();
    renderDialog(store);
    expect(screen.getByText("Type text to find.")).toBeTruthy();

    await userEvent.type(findInput(), "hello");
    expect(screen.getByText("2 match(es) in 2 subtitle(s).")).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: "Find next" }));

    expect(store.get(selectedIdsAtom)).toEqual(["a"]);
    expect(store.get(revealAtom)).toEqual({ id: "a" });
  });

  it("only matches case-sensitively when Match case is ticked", async () => {
    renderDialog(seedStore());

    await userEvent.type(findInput(), "hello");
    await userEvent.click(screen.getByRole("checkbox", { name: "Match case" }));

    expect(screen.getByText("1 match(es) in 1 subtitle(s).")).toBeTruthy();
  });

  it("replaces every occurrence with Replace all", async () => {
    const store = seedStore();
    renderDialog(store);

    await userEvent.type(findInput(), "hello");
    await userEvent.type(replaceInput(), "Hi");
    await userEvent.click(screen.getByRole("button", { name: "Replace all" }));

    expect(texts(store)).toEqual(["Hi world", "Hi again", "Bye"]);
    expect(screen.getByText("Replaced 2 occurrence(s).")).toBeTruthy();
  });

  it("replaces only the active subtitle with Replace and moves to the next match", async () => {
    const store = seedStore(["a"]);
    renderDialog(store);

    await userEvent.click(screen.getByRole("radio", { name: "All subtitles" }));
    await userEvent.type(findInput(), "hello");
    await userEvent.type(replaceInput(), "Hey");
    await userEvent.click(screen.getByRole("button", { name: "Replace" }));

    expect(texts(store)).toEqual(["Hey world", "hello again", "Bye"]);
    expect(store.get(selectedIdsAtom)).toEqual(["b"]);
  });

  it("limits matches to the selection that was open when the dialog opened", async () => {
    renderDialog(seedStore(["c"]));

    await userEvent.type(findInput(), "hello");

    expect(screen.getByText("0 match(es) in 0 subtitle(s).")).toBeTruthy();
    expect(
      (screen.getByRole("button", { name: "Replace all" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });

  it("finds the next match when Enter is pressed in the Find field", async () => {
    const store = seedStore(["c"]);
    renderDialog(store);

    await userEvent.type(findInput(), "bye{Enter}");

    expect(store.get(selectedIdsAtom)).toEqual(["c"]);
    expect(store.get(revealAtom)).toEqual({ id: "c" });
  });

  it("keeps Find next on the only match instead of reporting none", async () => {
    const store = seedStore(["c"]);
    renderDialog(store);

    await userEvent.type(findInput(), "bye");
    await userEvent.click(screen.getByRole("button", { name: "Find next" }));
    await userEvent.click(screen.getByRole("button", { name: "Find next" }));

    expect(store.get(selectedIdsAtom)).toEqual(["c"]);
    expect(screen.queryByText("No matches.")).toBeNull();
  });
});
