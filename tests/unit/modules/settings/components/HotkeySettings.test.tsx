import { MantineProvider } from "@mantine/core";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider, createStore } from "jotai";
import { beforeEach, describe, expect, it } from "vitest";
import { HotkeySettings } from "@/modules/settings/components/HotkeySettings";
import { theme } from "@/config/theme";
import { hotkeyOverridesAtom } from "@/modules/hotkeys/state/hotkeys";

const renderSettings = () => {
  const store = createStore();
  render(
    <MantineProvider theme={theme}>
      <Provider store={store}>
        <HotkeySettings />
      </Provider>
    </MantineProvider>,
  );
  return store;
};

beforeEach(() => {
  localStorage.clear();
});

describe("HotkeySettings", () => {
  it("remaps a shortcut from the next key press and stores the override", async () => {
    const store = renderSettings();

    await userEvent.click(
      screen.getByRole("button", { name: "Undo shortcut 1" }),
    );
    fireEvent.keyDown(window, { key: "u", ctrlKey: true });

    expect(store.get(hotkeyOverridesAtom)["edit.undo"]).toEqual(["mod+u"]);
    expect(
      screen.getByRole("button", { name: "Undo shortcut 1" }).textContent,
    ).toBe("Ctrl/Cmd + U");
  });

  it("refuses a key that another action already uses", async () => {
    const store = renderSettings();

    await userEvent.click(
      screen.getByRole("button", { name: "Undo shortcut 1" }),
    );
    fireEvent.keyDown(window, { key: "y", ctrlKey: true });

    expect(screen.getByRole("alert").textContent).toContain(
      "already used by Redo",
    );
    expect(store.get(hotkeyOverridesAtom)["edit.undo"]).toBeUndefined();
  });

  it("cancels capture on Escape and restores a single binding with Reset", async () => {
    const store = renderSettings();

    await userEvent.click(
      screen.getByRole("button", { name: "Undo shortcut 1" }),
    );
    fireEvent.keyDown(window, { key: "Escape" });
    expect(store.get(hotkeyOverridesAtom)).toEqual({});

    await userEvent.click(
      screen.getByRole("button", { name: "Undo shortcut 1" }),
    );
    fireEvent.keyDown(window, { key: "u", ctrlKey: true });
    const row = screen.getByText("Undo").parentElement as HTMLElement;
    await userEvent.click(within(row).getByRole("button", { name: "Reset" }));
    expect(store.get(hotkeyOverridesAtom)["edit.undo"]).toBeUndefined();
  });
});
