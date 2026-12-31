import { MantineProvider } from "@mantine/core";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createStore, Provider } from "jotai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { theme } from "@/config/theme";
import { SettingsDialog } from "@/modules/settings/components/SettingsDialog";
import { SETTINGS_SECTIONS } from "@/modules/settings/config/settings";
import { autosaveEnabledAtom } from "@/modules/settings/state/preferences";
import { resetSettings } from "@/modules/settings/utils/settingsFile";
import { dialogAtom } from "@/state/ui";

vi.mock("@/modules/settings/utils/settingsFile", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@/modules/settings/utils/settingsFile")
  >()),
  resetSettings: vi.fn(),
}));

const renderDialog = (store = createStore()) => {
  store.set(dialogAtom, "settings");
  render(
    <Provider store={store}>
      <MantineProvider theme={theme}>
        <SettingsDialog />
      </MantineProvider>
    </Provider>,
  );
  return store;
};

const nav = () => screen.getByRole("navigation", { name: "Settings sections" });
const pane = () => document.querySelector(".settings-content") as HTMLElement;

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
});

describe("SettingsDialog sections", () => {
  it.each(SETTINGS_SECTIONS.map((section) => [section.label, section]))(
    "shows the %s section when its sidebar entry is chosen",
    async (_label, section) => {
      renderDialog();
      await userEvent.click(within(nav()).getByText(section.label));
      expect(
        within(pane()).getAllByText(section.description).length,
      ).toBeGreaterThan(0);
    },
  );
});

describe("SettingsDialog groups", () => {
  it("collapses a group, and a search opens it again", async () => {
    renderDialog();
    const media = within(nav()).getByRole("button", { name: "Media" });
    expect(media.getAttribute("aria-expanded")).toBe("true");

    await userEvent.click(media);
    expect(media.getAttribute("aria-expanded")).toBe("false");

    const search = screen.getByRole("textbox", { name: "Search settings" });
    await userEvent.type(search, "karaoke");
    expect(
      within(nav())
        .getByRole("button", { name: "Media" })
        .getAttribute("aria-expanded"),
    ).toBe("true");

    await userEvent.clear(search);
    expect(
      within(nav())
        .getByRole("button", { name: "Media" })
        .getAttribute("aria-expanded"),
    ).toBe("false");
  });

  it("shows every section of a group when the query matches its title", async () => {
    renderDialog();
    await userEvent.type(
      screen.getByRole("textbox", { name: "Search settings" }),
      "media",
    );
    for (const label of ["Timeline", "Video", "Karaoke"]) {
      expect(within(nav()).getByText(label)).toBeTruthy();
    }
    expect(within(nav()).queryByText("Appearance")).toBeNull();
  });
});

describe("SettingsDialog search", () => {
  it("clears the query with the clear button and restores all sections", async () => {
    renderDialog();
    const search = screen.getByRole("textbox", { name: "Search settings" });
    await userEvent.type(search, "karaoke");
    expect(within(nav()).queryByText("Appearance")).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Clear search" }));

    expect((search as HTMLInputElement).value).toBe("");
    expect(within(nav()).getByText("Appearance")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Clear search" })).toBeNull();
  });

  it("matches a section by its label when no setting name matches", async () => {
    renderDialog();
    await userEvent.type(
      screen.getByRole("textbox", { name: "Search settings" }),
      "hotkeys",
    );
    expect(within(nav()).getByText("Hotkeys")).toBeTruthy();
    expect(within(nav()).queryByText("Appearance")).toBeNull();
  });

  it("shows the query in the no-match message, trimmed", async () => {
    renderDialog();
    await userEvent.type(
      screen.getByRole("textbox", { name: "Search settings" }),
      "  qqq  ",
    );
    expect(screen.getByText("No settings match “qqq”.")).toBeTruthy();
  });
});

describe("SettingsDialog footer", () => {
  it("closes the dialog with Cancel", async () => {
    const store = renderDialog();
    expect(store.get(dialogAtom)).toBe("settings");
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(store.get(dialogAtom)).toBeNull();
  });

  it("dismisses the reset confirmation without resetting", async () => {
    const store = renderDialog();
    store.set(autosaveEnabledAtom, false);
    await userEvent.click(screen.getByRole("button", { name: "Reset all" }));
    expect(
      await screen.findByText(
        "This resets every setting to its default, including hotkeys.",
      ),
    ).toBeTruthy();

    const confirm = screen.getByRole("dialog", { name: "Reset settings?" });
    await userEvent.click(
      within(confirm).getByRole("button", { name: "Cancel" }),
    );

    expect(resetSettings).not.toHaveBeenCalled();
    expect(store.get(autosaveEnabledAtom)).toBe(false);
  });

  it("clears all saved settings and reloads when Reset all is confirmed", async () => {
    const reload = vi.fn();
    const original = window.location;
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { ...original, reload },
    });
    try {
      renderDialog();
      await userEvent.click(screen.getByRole("button", { name: "Reset all" }));
      const confirm = await screen.findByRole("dialog", {
        name: "Reset settings?",
      });
      await userEvent.click(
        within(confirm).getByRole("button", { name: "Reset" }),
      );

      expect(resetSettings).toHaveBeenCalledTimes(1);
      expect(reload).toHaveBeenCalledTimes(1);
    } finally {
      Object.defineProperty(window, "location", {
        configurable: true,
        value: original,
      });
    }
  });

  it("resets only the open section's settings", async () => {
    const store = renderDialog();
    store.set(autosaveEnabledAtom, false);
    await userEvent.click(within(nav()).getByText("Backup & recovery"));
    await userEvent.click(
      screen.getByRole("button", { name: "Reset section" }),
    );
    const confirm = await screen.findByRole("dialog", {
      name: "Reset settings?",
    });
    expect(
      within(confirm).getByText(
        "This resets the Backup & recovery settings to their defaults.",
      ),
    ).toBeTruthy();
    await userEvent.click(
      within(confirm).getByRole("button", { name: "Reset" }),
    );

    expect(store.get(autosaveEnabledAtom)).toBe(true);
    expect(resetSettings).not.toHaveBeenCalled();
  });
});
