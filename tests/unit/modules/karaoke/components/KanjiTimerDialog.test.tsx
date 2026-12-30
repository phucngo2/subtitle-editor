import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createStore, Provider } from "jotai";
import { describe, expect, it } from "vitest";
import { theme } from "@/config/theme";
import { KanjiTimerDialog } from "@/modules/karaoke/components/KanjiTimerDialog";
import { scriptAtom } from "@/modules/ass/state/script";
import { createEmptyScript, createSubtitleItem } from "@/modules/ass/utils/ass";
import { kanjiInterpolationAtom } from "@/modules/settings/state/preferences";
import type { AssStyle } from "@/modules/ass/utils/types";

const seedStore = (styles: string[] = ["Kana", "Kanji"]) => {
  const store = createStore();
  store.set(scriptAtom, {
    ...createEmptyScript(),
    styles: styles.map((name) => ({ Name: name }) as AssStyle),
    events: [
      createSubtitleItem({
        id: "k1",
        style: "Kana",
        start: 0,
        end: 2000,
        text: "{\\k10}か{\\k10}な",
      }),
      createSubtitleItem({
        id: "k2",
        style: "Kana",
        start: 2000,
        end: 3000,
        text: "{\\k10}た",
      }),
      createSubtitleItem({
        id: "d1",
        style: "Kanji",
        start: 0,
        end: 1000,
        text: "漢字",
      }),
      createSubtitleItem({
        id: "d2",
        style: "Kanji",
        start: 2000,
        end: 3000,
        text: "言",
      }),
    ],
  });
  return store;
};

const renderDialog = (store = seedStore()) => {
  render(
    <Provider store={store}>
      <MantineProvider theme={theme} env="test">
        <KanjiTimerDialog />
      </MantineProvider>
    </Provider>,
  );
  return store;
};

const destText = (store: ReturnType<typeof seedStore>, id: string) =>
  store.get(scriptAtom).events.find((event) => event.id === id)?.text;

describe("KanjiTimerDialog", () => {
  it("links groups, accepts the line, and writes it back only on Close", async () => {
    const store = seedStore();
    store.set(kanjiInterpolationAtom, false);
    renderDialog(store);
    await userEvent.click(screen.getByRole("button", { name: "Start" }));
    expect(screen.getByText(/Line 1 of 2/)).toBeTruthy();

    await userEvent.keyboard("{Enter}");
    await userEvent.keyboard("{Enter}");
    await userEvent.keyboard("{Enter}");

    expect(screen.getByText(/Line 2 of 2/)).toBeTruthy();
    expect(destText(store, "d1")).toBe("漢字");

    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(destText(store, "d1")).toBe("{\\k10}漢{\\k10}字");
  });

  it("goes back a line and drops its accepted timing", async () => {
    const store = seedStore();
    store.set(kanjiInterpolationAtom, false);
    renderDialog(store);
    await userEvent.click(screen.getByRole("button", { name: "Start" }));
    await userEvent.keyboard("{Enter}{Enter}{Enter}");
    expect(screen.getByText(/Line 2 of 2/)).toBeTruthy();

    await userEvent.click(
      screen.getByRole("button", { name: "Go back a line" }),
    );
    expect(screen.getByText(/Line 1 of 2/)).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(destText(store, "d1")).toBe("漢字");
  });

  it("unlinks the last group", async () => {
    const store = seedStore();
    store.set(kanjiInterpolationAtom, false);
    renderDialog(store);
    await userEvent.click(screen.getByRole("button", { name: "Start" }));
    await userEvent.keyboard("{Enter}");
    expect(screen.queryByText(/No groups yet/)).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: /Unlink/ }));
    expect(screen.getByText(/No groups yet/)).toBeTruthy();
  });

  it("advances one side when a skip button is pressed and reports when finished", async () => {
    renderDialog();
    await userEvent.click(screen.getByRole("button", { name: "Start" }));
    await userEvent.click(
      screen.getByRole("button", { name: "Skip destination line" }),
    );
    expect(screen.getByText(/Line 2 of 2/)).toBeTruthy();

    await userEvent.click(
      screen.getByRole("button", { name: "Skip destination line" }),
    );
    expect(screen.getByText(/Finished/)).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: "Stop" }));
    expect(screen.getByRole("button", { name: "Start" })).toBeTruthy();
  });

  it("toggles the interpolation preference from the checkbox", async () => {
    const store = seedStore();
    store.set(kanjiInterpolationAtom, true);
    renderDialog(store);
    await userEvent.click(screen.getByRole("button", { name: "Start" }));
    const checkbox = screen.getByRole("checkbox", {
      name: "Attempt to interpolate kanji",
    });
    expect((checkbox as HTMLInputElement).checked).toBe(true);
    await userEvent.click(checkbox);
    expect(store.get(kanjiInterpolationAtom)).toBe(false);
  });

  it("shows shortcut keys in the help panel", async () => {
    renderDialog();
    await userEvent.click(screen.getByRole("button", { name: "Start" }));
    const before = screen.getAllByText("Destination longer").length;
    await userEvent.click(screen.getByRole("button", { name: "Help" }));
    expect(screen.getAllByText("Destination longer")).toHaveLength(before + 1);
    await userEvent.click(screen.getByRole("button", { name: "Hide help" }));
    expect(screen.getAllByText("Destination longer")).toHaveLength(before);
  });

  it("renders highlight adjust buttons with their hotkeys and keeps the session on click", async () => {
    renderDialog();
    await userEvent.click(screen.getByRole("button", { name: "Start" }));
    const longer = screen.getByRole("button", { name: /Destination longer/ });
    expect(longer.textContent).toContain("Right arrow");
    await userEvent.click(longer);
    await userEvent.click(
      screen.getByRole("button", { name: /Source shorter/ }),
    );
    expect(screen.getByText(/Line 1 of 2/)).toBeTruthy();
  });

  it("keeps Start disabled when both styles are the same", () => {
    renderDialog(seedStore(["Kana"]));
    expect(
      screen.getByRole("button", { name: "Start" }).hasAttribute("disabled"),
    ).toBe(true);
    expect(screen.getByText(/Pick two different styles/)).toBeTruthy();
  });

  it("asks for a style when the script has none", () => {
    renderDialog(seedStore([]));
    expect(screen.getByText(/Add a style before using/)).toBeTruthy();
  });
});
