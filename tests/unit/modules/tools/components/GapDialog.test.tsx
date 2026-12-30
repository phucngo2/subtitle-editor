import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createStore, Provider } from "jotai";
import { describe, expect, it } from "vitest";
import { theme } from "@/config/theme";
import { GapDialog } from "@/modules/tools/components/GapDialog";
import { createEmptyScript, createSubtitleItem } from "@/modules/ass/utils/ass";
import { scriptAtom } from "@/modules/ass/state/script";
import { dialogAtom, selectedIdsAtom } from "@/state/ui";

const seedStore = (selectedIds: string[] = ["a", "b"]) => {
  const store = createStore();
  store.set(scriptAtom, {
    ...createEmptyScript(),
    events: [
      createSubtitleItem({ id: "a", start: 1000, end: 2000, text: "One" }),
      createSubtitleItem({ id: "b", start: 3000, end: 4000, text: "Two" }),
    ],
  });
  store.set(selectedIdsAtom, selectedIds);
  store.set(dialogAtom, "gaps");
  return store;
};

const renderDialog = (store: ReturnType<typeof createStore>) =>
  render(
    <Provider store={store}>
      <MantineProvider theme={theme}>
        <GapDialog />
      </MantineProvider>
    </Provider>,
  );

const gapInput = () => screen.getByRole("textbox", { name: "Gap" });
const applyButton = () =>
  screen.getByRole("button", { name: "Apply" }) as HTMLButtonElement;

describe("GapDialog", () => {
  it("inserts a gap before each selected subtitle after the first", async () => {
    const store = seedStore();
    renderDialog(store);

    expect(
      screen.getByText("2 selected subtitle(s) will be affected."),
    ).toBeTruthy();
    await userEvent.clear(gapInput());
    await userEvent.type(gapInput(), "250");
    await userEvent.click(applyButton());

    const [first, second] = store.get(scriptAtom).events;
    expect([first.start, first.end]).toEqual([1000, 2000]);
    expect([second.start, second.end]).toEqual([3250, 4250]);
    expect(store.get(dialogAtom)).toBeNull();
  });

  it("removes the gap before each selected subtitle when remove is chosen", async () => {
    const store = seedStore();
    renderDialog(store);

    await userEvent.click(screen.getByRole("radio", { name: "Remove gap" }));
    await userEvent.clear(gapInput());
    await userEvent.type(gapInput(), "250");
    await userEvent.click(applyButton());

    const second = store.get(scriptAtom).events[1];
    expect(second.start).toBe(2750);
  });

  it("disables Apply and prompts for a selection when nothing is selected", () => {
    const store = seedStore([]);
    renderDialog(store);

    expect(
      screen.getByText("Select subtitles to apply the gap to."),
    ).toBeTruthy();
    expect(applyButton().disabled).toBe(true);
  });

  it("disables Apply when the gap is cleared to zero", async () => {
    const store = seedStore();
    renderDialog(store);

    await userEvent.clear(gapInput());

    expect(applyButton().disabled).toBe(true);
  });
});
