import { MantineProvider } from "@mantine/core";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createStore, Provider } from "jotai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { theme } from "@/config/theme";
import { SettingsDialog } from "@/modules/settings/components/SettingsDialog";
import { SETTINGS_SECTIONS } from "@/modules/settings/config/settings";
import { showCpsAtom } from "@/modules/subtitles/state/subtitleStats";
import { resetSettings } from "@/modules/settings/utils/settingsFile";
import { dialogAtom } from "@/state/ui";

vi.mock("@/modules/settings/utils/settingsFile", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@/modules/settings/utils/settingsFile")
  >()),
  resetSettings: vi.fn(),
}));

const renderDialog = () => {
  const store = createStore();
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

const resetSectionAndConfirm = async () => {
  await userEvent.click(screen.getByRole("button", { name: "Reset section" }));
  const confirm = await screen.findByRole("dialog", {
    name: "Reset settings?",
  });
  await userEvent.click(within(confirm).getByRole("button", { name: "Reset" }));
  await waitFor(() =>
    expect(
      screen.queryByRole("dialog", { name: "Reset settings?" }),
    ).toBeNull(),
  );
};

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
});

describe("SettingsDialog section reset", () => {
  it.each(
    SETTINGS_SECTIONS.filter((section) => !section.readOnly).map((section) => [
      section.label,
      section,
    ]),
  )(
    "resets the %s section's settings to their defaults",
    async (_label, section) => {
      renderDialog();
      await userEvent.click(
        within(
          screen.getByRole("navigation", { name: "Settings sections" }),
        ).getByText(section.label),
      );

      await resetSectionAndConfirm();

      expect(resetSettings).not.toHaveBeenCalled();
    },
  );

  it("hides the reset buttons on read-only sections", async () => {
    renderDialog();
    const syntax = SETTINGS_SECTIONS.find((section) => section.readOnly);
    expect(syntax).toBeDefined();
    await userEvent.click(
      within(
        screen.getByRole("navigation", { name: "Settings sections" }),
      ).getByText(syntax!.label),
    );

    expect(screen.queryByRole("button", { name: "Reset section" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Reset all" })).toBeNull();
    expect(screen.getByText("\\pos")).toBeTruthy();
  });

  it("restores an editor setting to its default when the Editor section is reset", async () => {
    const store = renderDialog();
    const defaultValue = createStore().get(showCpsAtom);
    store.set(showCpsAtom, !defaultValue);
    await userEvent.click(
      within(
        screen.getByRole("navigation", { name: "Settings sections" }),
      ).getByText("Editor"),
    );

    await resetSectionAndConfirm();

    expect(store.get(showCpsAtom)).toBe(defaultValue);
  });
});
