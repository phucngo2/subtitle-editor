import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createStore, Provider } from "jotai";
import { beforeEach, describe, expect, it } from "vitest";
import { theme } from "@/config/theme";
import { GoToDialog } from "@/modules/tools/components/GoToDialog";
import { createEmptyScript, createSubtitleItem } from "@/modules/ass/utils/ass";
import { scriptAtom } from "@/modules/ass/state/script";
import { setPlayheadMs } from "@/modules/timeline/state/playhead";
import {
  dialogAtom,
  mediaRequestAtom,
  revealAtom,
  selectedIdsAtom,
} from "@/state/ui";

const seedStore = (selectedIds: string[] = ["a"]) => {
  const store = createStore();
  store.set(scriptAtom, {
    ...createEmptyScript(),
    events: [
      createSubtitleItem({ id: "a", start: 1000, end: 2000, text: "One" }),
      createSubtitleItem({ id: "b", start: 3000, end: 4000, text: "Two" }),
      createSubtitleItem({
        id: "c",
        start: 4000,
        end: 5000,
        text: "Note",
        comment: true,
      }),
    ],
  });
  store.set(selectedIdsAtom, selectedIds);
  store.set(dialogAtom, "goTo");
  return store;
};

const renderDialog = (store: ReturnType<typeof createStore>) =>
  render(
    <Provider store={store}>
      <MantineProvider theme={theme}>
        <GoToDialog />
      </MantineProvider>
    </Provider>,
  );

const lineInput = () => screen.getByRole("textbox", { name: "Line number" });
const timeInput = () => screen.getByRole("textbox", { name: "Time" });

describe("GoToDialog", () => {
  beforeEach(() => {
    setPlayheadMs(0);
  });

  it("selects the requested line and requests a seek to its start", async () => {
    const store = seedStore(["a"]);
    renderDialog(store);

    await userEvent.type(lineInput(), "2");
    expect(screen.getByText(/Two/)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Go" }));

    expect(store.get(selectedIdsAtom)).toEqual(["b"]);
    expect(store.get(revealAtom)).toEqual({ id: "b" });
    expect(store.get(mediaRequestAtom)).toEqual({ kind: "seek", ms: 3000 });
    expect(store.get(dialogAtom)).toBeNull();
  });

  it("reports a line number that does not exist and disables Go", async () => {
    const store = seedStore();
    renderDialog(store);

    await userEvent.type(lineInput(), "9");

    expect(screen.getByText("There is no line with this number.")).toBeTruthy();
    expect(
      (screen.getByRole("button", { name: "Go" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });

  it("submits the line form with Enter", async () => {
    const store = seedStore();
    renderDialog(store);

    await userEvent.type(lineInput(), "1{Enter}");

    expect(store.get(mediaRequestAtom)).toEqual({ kind: "seek", ms: 1000 });
    expect(store.get(selectedIdsAtom)).toEqual(["a"]);
    expect(store.get(dialogAtom)).toBeNull();
  });

  it("seeks to a typed time and selects the line playing at that time", async () => {
    const store = seedStore(["a"]);
    renderDialog(store);

    await userEvent.click(screen.getByRole("radio", { name: "Time" }));
    await userEvent.clear(timeInput());
    await userEvent.type(timeInput(), "0:00:03.50");
    await userEvent.click(screen.getByRole("button", { name: "Go" }));

    expect(store.get(mediaRequestAtom)).toEqual({ kind: "seek", ms: 3500 });
    expect(store.get(selectedIdsAtom)).toEqual(["b"]);
  });

  it("seeks without changing the selection when the select-at-time option is off", async () => {
    const store = seedStore(["a"]);
    renderDialog(store);

    await userEvent.click(screen.getByRole("radio", { name: "Time" }));
    await userEvent.clear(timeInput());
    await userEvent.type(timeInput(), "0:00:03.50");
    await userEvent.click(
      screen.getByRole("checkbox", { name: "Select the line at this time" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Go" }));

    expect(store.get(mediaRequestAtom)).toEqual({ kind: "seek", ms: 3500 });
    expect(store.get(selectedIdsAtom)).toEqual(["a"]);
  });

  it("shows a validation message for an unreadable time", async () => {
    const store = seedStore();
    renderDialog(store);

    await userEvent.click(screen.getByRole("radio", { name: "Time" }));
    await userEvent.clear(timeInput());
    await userEvent.type(timeInput(), "soon");

    expect(screen.getByText("Enter a time such as 0:01:23.45.")).toBeTruthy();
    expect(
      (screen.getByRole("button", { name: "Go" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });

  it("closes the dialog without seeking when cancelled", async () => {
    const store = seedStore();
    renderDialog(store);

    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(store.get(dialogAtom)).toBeNull();
    expect(store.get(mediaRequestAtom)).toBeNull();
  });
});
