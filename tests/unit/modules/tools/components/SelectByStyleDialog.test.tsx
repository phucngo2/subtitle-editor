import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createStore, Provider } from "jotai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { theme } from "@/config/theme";
import { SelectByStyleDialog } from "@/modules/tools/components/SelectByStyleDialog";
import { createEmptyScript, createSubtitleItem } from "@/modules/ass/utils/ass";
import { scriptAtom } from "@/modules/ass/state/script";
import { dialogAtom, selectedIdsAtom } from "@/state/ui";
import { notify } from "@/helpers/notify";

vi.mock("@/helpers/notify", () => ({ notify: vi.fn() }));

const seedStore = (events = defaultEvents(), selectedIds: string[] = []) => {
  const store = createStore();
  store.set(scriptAtom, { ...createEmptyScript(), events });
  store.set(selectedIdsAtom, selectedIds);
  store.set(dialogAtom, "selectStyle");
  return store;
};

const defaultEvents = () => [
  createSubtitleItem({ id: "a", start: 1000, end: 2000, style: "Top" }),
  createSubtitleItem({ id: "b", start: 3000, end: 4000, style: "Default" }),
  createSubtitleItem({ id: "c", start: 5000, end: 6000, style: "Default" }),
  createSubtitleItem({ id: "d", start: 7000, end: 8000, style: "Alt" }),
];

const renderDialog = (store: ReturnType<typeof createStore>) =>
  render(
    <Provider store={store}>
      <MantineProvider theme={theme}>
        <SelectByStyleDialog />
      </MantineProvider>
    </Provider>,
  );

const selectApplyButton = () =>
  screen.getByRole("button", { name: "Select" }) as HTMLButtonElement;

describe("SelectByStyleDialog", () => {
  beforeEach(() => {
    vi.mocked(notify).mockClear();
  });

  it("lists each style once, sorted, with its subtitle count", async () => {
    renderDialog(seedStore());

    await userEvent.click(screen.getByRole("combobox", { name: "Style" }));

    expect(await screen.findByText("Alt (1)")).toBeTruthy();
    expect(screen.getByText("Default (2)")).toBeTruthy();
    expect(screen.getByText("Top (1)")).toBeTruthy();
    const options = screen
      .getAllByText(/\(\d\)$/)
      .map((option) => option.textContent);
    expect(options).toEqual(["Alt (1)", "Default (2)", "Top (1)"]);
  });

  it("replaces the selection with every subtitle using the chosen style", async () => {
    const store = seedStore(defaultEvents(), ["a"]);
    renderDialog(store);

    expect(
      screen.getByText("1 subtitle(s) are currently selected."),
    ).toBeTruthy();
    expect(selectApplyButton().disabled).toBe(true);

    await userEvent.click(screen.getByRole("combobox", { name: "Style" }));
    await userEvent.click(await screen.findByText("Default (2)"));
    await userEvent.click(selectApplyButton());

    expect(store.get(selectedIdsAtom)).toEqual(["b", "c"]);
    expect(notify).toHaveBeenCalledWith("Selected 2 subtitle(s)");
    expect(store.get(dialogAtom)).toBeNull();
  });

  it("filters styles as the user types", async () => {
    renderDialog(seedStore());

    const input = screen.getByRole("combobox", { name: "Style" });
    await userEvent.type(input, "alt");

    expect(await screen.findByText("Alt (1)")).toBeTruthy();
    expect(screen.queryByText("Top (1)")).toBeNull();
  });

  it("explains that there are no styles when the script has no subtitles", () => {
    renderDialog(seedStore([]));

    expect(
      screen.getByPlaceholderText("No styles in this script"),
    ).toBeTruthy();
  });
});
