import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createStore, Provider } from "jotai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { theme } from "@/config/theme";
import { AdvancedSelectDialog } from "@/modules/tools/components/AdvancedSelectDialog";
import { createEmptyScript, createSubtitleItem } from "@/modules/ass/utils/ass";
import { scriptAtom } from "@/modules/ass/state/script";
import { dialogAtom, selectedIdsAtom } from "@/state/ui";
import { notify } from "@/helpers/notify";

vi.mock("@/helpers/notify", () => ({ notify: vi.fn() }));

// Mantine's Select scrolls the highlighted option into view, which jsdom does not implement.
Element.prototype.scrollIntoView = vi.fn();

const seedStore = (selectedIds: string[] = []) => {
  const store = createStore();
  store.set(scriptAtom, {
    ...createEmptyScript(),
    events: [
      createSubtitleItem({
        id: "a",
        start: 0,
        end: 1000,
        text: "Hello there",
        name: "Bob",
      }),
      createSubtitleItem({
        id: "b",
        start: 2000,
        end: 3000,
        style: "Sign",
        layer: 1,
        text: "World",
      }),
      createSubtitleItem({
        id: "c",
        start: 4000,
        end: 5000,
        comment: true,
        text: "Note",
      }),
    ],
  });
  store.set(selectedIdsAtom, selectedIds);
  store.set(dialogAtom, "advancedSelect");
  return store;
};

const renderDialog = (store: ReturnType<typeof createStore>) =>
  render(
    <Provider store={store}>
      <MantineProvider theme={theme}>
        <AdvancedSelectDialog />
      </MantineProvider>
    </Provider>,
  );

const textInput = (name: string) => screen.getByRole("textbox", { name });
const selectButton = () => screen.getByRole("button", { name: "Select" });
const selectedIds = (store: ReturnType<typeof createStore>) =>
  store.get(selectedIdsAtom);

describe("AdvancedSelectDialog", () => {
  beforeEach(() => {
    vi.mocked(notify).mockClear();
  });

  it("keeps Select disabled until a filter is entered", () => {
    renderDialog(seedStore());

    expect((selectButton() as HTMLButtonElement).disabled).toBe(true);
    expect(
      screen.getByText("0 subtitle(s) are currently selected."),
    ).toBeTruthy();
  });

  it("selects text matches case-insensitively and reports the count", async () => {
    const store = seedStore();
    renderDialog(store);

    await userEvent.type(textInput("Text"), "hello");
    await userEvent.click(selectButton());

    expect(selectedIds(store)).toEqual(["a"]);
    expect(notify).toHaveBeenCalledWith("Selected 1 subtitle(s)");
    expect(store.get(dialogAtom)).toBeNull();
  });

  it("matches case exactly when Match case is on", async () => {
    const store = seedStore();
    renderDialog(store);

    await userEvent.click(screen.getByRole("switch", { name: "Match case" }));
    await userEvent.type(textInput("Text"), "hello");
    await userEvent.click(selectButton());

    expect(selectedIds(store)).toEqual([]);
  });

  it("treats the text as a regular expression when enabled", async () => {
    const store = seedStore();
    renderDialog(store);

    await userEvent.click(
      screen.getByRole("switch", { name: "Regular expression" }),
    );
    await userEvent.type(textInput("Text"), "^W.rld$");
    await userEvent.click(selectButton());

    expect(selectedIds(store)).toEqual(["b"]);
  });

  it("blocks Select and shows an error for an invalid regular expression", async () => {
    renderDialog(seedStore());

    await userEvent.click(
      screen.getByRole("switch", { name: "Regular expression" }),
    );
    await userEvent.type(textInput("Text"), "(");

    expect((selectButton() as HTMLButtonElement).disabled).toBe(true);
  });

  it("filters by style", async () => {
    const store = seedStore();
    renderDialog(store);

    await userEvent.click(screen.getByRole("combobox", { name: "Style" }));
    await userEvent.click(await screen.findByText("Sign"));
    await userEvent.click(selectButton());
    expect(selectedIds(store)).toEqual(["b"]);
  });

  it("filters by actor", async () => {
    const store = seedStore();
    renderDialog(store);

    await userEvent.type(textInput("Actor"), "bob");
    await userEvent.click(selectButton());

    expect(selectedIds(store)).toEqual(["a"]);
  });

  it("filters by layer number", async () => {
    const store = seedStore();
    renderDialog(store);

    await userEvent.type(screen.getByRole("textbox", { name: "Layer" }), "1");
    await userEvent.click(selectButton());

    expect(selectedIds(store)).toEqual(["b"]);
  });

  it("matches comment lines only when Include comments is on", async () => {
    const store = seedStore();
    renderDialog(store);

    await userEvent.type(textInput("Text"), "note");
    await userEvent.click(selectButton());
    expect(selectedIds(store)).toEqual(["c"]);

    await userEvent.click(
      screen.getByRole("switch", { name: "Include comments" }),
    );
    await userEvent.click(selectButton());
    expect(selectedIds(store)).toEqual([]);
  });

  it("keeps lines that overlap a time range, not only lines inside it", async () => {
    const store = seedStore();
    renderDialog(store);

    await userEvent.type(textInput("From"), "0:00:00.500");
    await userEvent.type(textInput("To"), "0:00:02.500");
    await userEvent.click(selectButton());

    expect(selectedIds(store)).toEqual(["a", "b"]);
  });

  it("selects the lines inside a valid time range", async () => {
    const store = seedStore();
    renderDialog(store);

    await userEvent.type(textInput("From"), "0:00:01.500");
    await userEvent.type(textInput("To"), "0:00:03.500");
    await userEvent.click(selectButton());

    expect(selectedIds(store)).toEqual(["b"]);
  });

  it("rejects a time range whose end is not after its start", async () => {
    renderDialog(seedStore());

    await userEvent.type(textInput("From"), "0:00:05.000");
    await userEvent.type(textInput("To"), "0:00:01.000");

    expect(screen.getByText("End must be after start")).toBeTruthy();
    expect((selectButton() as HTMLButtonElement).disabled).toBe(true);
  });

  it("rejects a malformed time", async () => {
    renderDialog(seedStore());

    await userEvent.type(textInput("From"), "soon");

    expect(screen.getByText("Use H:MM:SS.mmm")).toBeTruthy();
  });

  it("adds matches to the current selection in Add mode", async () => {
    const store = seedStore(["a"]);
    renderDialog(store);

    await userEvent.click(screen.getByRole("radio", { name: "Add" }));
    await userEvent.type(textInput("Text"), "world");
    await userEvent.click(selectButton());

    expect(selectedIds(store)).toEqual(["a", "b"]);
  });

  it("keeps only matches that are already selected in Narrow mode", async () => {
    const store = seedStore(["a", "b"]);
    renderDialog(store);

    await userEvent.click(screen.getByRole("radio", { name: "Narrow" }));
    await userEvent.type(textInput("Text"), "world");
    await userEvent.click(selectButton());

    expect(selectedIds(store)).toEqual(["b"]);
  });

  it("closes the dialog from Cancel", async () => {
    const store = seedStore();
    renderDialog(store);

    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(store.get(dialogAtom)).toBeNull();
  });
});
