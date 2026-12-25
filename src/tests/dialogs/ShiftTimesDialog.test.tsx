import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createStore, Provider } from "jotai";
import { describe, expect, it } from "vitest";
import { theme } from "../../config/theme";
import { ShiftTimesDialog } from "../../components/dialogs/ShiftTimesDialog";
import { createEmptyScript, createSubtitleItem } from "../../utils/ass/ass";
import { scriptAtom } from "../../state/script";
import { dialogAtom, selectedIdsAtom } from "../../state/ui";

const seedStore = (selectedIds: string[] = []) => {
  const store = createStore();
  store.set(scriptAtom, {
    ...createEmptyScript(),
    events: [
      createSubtitleItem({ id: "a", start: 1000, end: 2000, text: "One" }),
      createSubtitleItem({ id: "b", start: 3000, end: 4000, text: "Two" }),
    ],
  });
  store.set(selectedIdsAtom, selectedIds);
  store.set(dialogAtom, "shift");
  return store;
};

const renderDialog = (store: ReturnType<typeof createStore>) =>
  render(
    <Provider store={store}>
      <MantineProvider theme={theme}>
        <ShiftTimesDialog />
      </MantineProvider>
    </Provider>,
  );

const offsetInput = () =>
  screen.getByRole("textbox", { name: "Offset" }) as HTMLInputElement;

describe("ShiftTimesDialog", () => {
  it("shifts the selected subtitles by the offset and closes", async () => {
    const store = seedStore(["a"]);
    renderDialog(store);

    const apply = screen.getByRole("button", { name: "Apply" });
    expect((apply as HTMLButtonElement).disabled).toBe(true);

    await userEvent.clear(offsetInput());
    await userEvent.type(offsetInput(), "500");
    expect(screen.getByText("1 subtitle(s) will be affected.")).toBeTruthy();
    expect((apply as HTMLButtonElement).disabled).toBe(false);

    await userEvent.click(apply);

    const [first, second] = store.get(scriptAtom).events;
    expect([first.start, first.end]).toEqual([1500, 2500]);
    expect([second.start, second.end]).toEqual([3000, 4000]);
    expect(store.get(dialogAtom)).toBeNull();
  });

  it("applies negative offsets to all subtitles when the scope is switched", async () => {
    const store = seedStore(["a"]);
    renderDialog(store);

    await userEvent.click(screen.getByRole("radio", { name: "All subtitles" }));
    await userEvent.clear(offsetInput());
    await userEvent.type(offsetInput(), "-1500");
    expect(screen.getByText("2 subtitle(s) will be affected.")).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: "Apply" }));

    const [first, second] = store.get(scriptAtom).events;
    expect([first.start, first.end]).toEqual([0, 500]);
    expect([second.start, second.end]).toEqual([1500, 2500]);
  });

  it("cannot apply when neither start nor end is moved", async () => {
    renderDialog(seedStore(["a"]));

    await userEvent.clear(offsetInput());
    await userEvent.type(offsetInput(), "200");
    await userEvent.click(screen.getByRole("checkbox", { name: "Start" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "End" }));

    expect(
      (screen.getByRole("button", { name: "Apply" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });

  it("disables the Selected scope when nothing is selected", () => {
    renderDialog(seedStore([]));

    expect(
      (screen.getByRole("radio", { name: "Selected" }) as HTMLInputElement)
        .disabled,
    ).toBe(true);
    expect(screen.getByText("2 subtitle(s) will be affected.")).toBeTruthy();
  });
});
