import { MantineProvider } from "@mantine/core";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import packageJson from "../../../../../package.json";
import { SettingsDialog } from "@/modules/settings/components/SettingsDialog";
import { theme } from "@/config/theme";

describe("SettingsDialog", () => {
  it("shows the app version in the About & updates section", async () => {
    render(
      <MantineProvider theme={theme}>
        <SettingsDialog />
      </MantineProvider>,
    );

    await userEvent.click(screen.getByText("About & updates"));

    expect(screen.getByText(`Version ${packageJson.version}`)).toBeTruthy();
  });

  it("switches and persists the color scheme from the segmented control", async () => {
    localStorage.removeItem("mantine-color-scheme-value");
    render(
      <MantineProvider theme={theme} defaultColorScheme="light">
        <SettingsDialog />
      </MantineProvider>,
    );

    const dark = screen.getByRole("radio", { name: "Dark" });
    expect((dark as HTMLInputElement).checked).toBe(false);

    await userEvent.click(dark);

    expect((dark as HTMLInputElement).checked).toBe(true);
    expect(localStorage.getItem("mantine-color-scheme-value")).toBe("dark");
  });

  it("has the automatic update check off by default and persists changes", async () => {
    localStorage.removeItem("app.updateCheck");
    render(
      <MantineProvider theme={theme}>
        <SettingsDialog />
      </MantineProvider>,
    );

    await userEvent.click(screen.getByText("About & updates"));
    const toggle = document.querySelector<HTMLInputElement>(
      'input[type="checkbox"]',
    )!;
    expect(toggle.checked).toBe(false);

    await userEvent.click(toggle);

    expect(toggle.checked).toBe(true);
    expect(localStorage.getItem("app.updateCheck")).toBe("true");
  });

  it("asks for confirmation before resetting a section", async () => {
    render(
      <MantineProvider theme={theme}>
        <SettingsDialog />
      </MantineProvider>,
    );

    await userEvent.click(screen.getByText("About & updates"));
    const toggle = document.querySelector<HTMLInputElement>(
      'input[type="checkbox"]',
    )!;
    // Shared settings persist between tests, so force the toggle on before testing the reset.
    if (!toggle.checked) await userEvent.click(toggle);
    expect(toggle.checked).toBe(true);

    await userEvent.click(
      screen.getByRole("button", { name: "Reset section" }),
    );
    expect(await screen.findByText("Reset settings?")).toBeTruthy();
    const confirm = screen.getByRole("dialog", { name: "Reset settings?" });
    await userEvent.click(
      within(confirm).getByRole("button", { name: "Cancel" }),
    );
    expect(toggle.checked).toBe(true);

    await userEvent.click(
      screen.getByRole("button", { name: "Reset section" }),
    );
    await userEvent.click(await screen.findByRole("button", { name: "Reset" }));
    expect(toggle.checked).toBe(false);
  });

  it("shows the reading speed settings under the Editor section", async () => {
    render(
      <MantineProvider theme={theme}>
        <SettingsDialog />
      </MantineProvider>,
    );

    await userEvent.click(screen.getByText("Editor"));

    expect(
      screen.getByText("Reading speed (characters per second)"),
    ).toBeTruthy();
  });

  it("finds a setting by name and opens its section", async () => {
    render(
      <MantineProvider theme={theme}>
        <SettingsDialog />
      </MantineProvider>,
    );

    await userEvent.type(
      screen.getByRole("textbox", { name: "Search settings" }),
      "spell",
    );

    const sections = screen.getByRole("navigation", {
      name: "Settings sections",
    });
    // Only the Editor section matches, and it names the matching setting.
    expect(within(sections).getByText("Editor")).toBeTruthy();
    expect(within(sections).queryByText("Appearance")).toBeNull();
    expect(within(sections).getByText("Spell check")).toBeTruthy();
    // The pane follows the search to the matching section.
    expect(screen.getByRole("switch", { name: "Spell check" })).toBeTruthy();

    await userEvent.type(
      screen.getByRole("textbox", { name: "Search settings" }),
      "zzz",
    );
    expect(screen.getByText(/No settings match/)).toBeTruthy();
  });

  it("finds and persists autosave settings and resets them by section", async () => {
    localStorage.removeItem("backup.enabled");
    render(
      <MantineProvider theme={theme}>
        <SettingsDialog />
      </MantineProvider>,
    );
    await userEvent.type(
      screen.getByRole("textbox", { name: "Search settings" }),
      "autosave",
    );
    const toggle = screen.getByRole("switch", {
      name: "Autosave",
    }) as HTMLInputElement;
    expect(toggle.checked).toBe(true);
    await userEvent.click(toggle);
    expect(localStorage.getItem("backup.enabled")).toBe("false");
    await userEvent.click(
      screen.getByRole("button", { name: "Reset section" }),
    );
    await userEvent.click(await screen.findByRole("button", { name: "Reset" }));
    expect(toggle.checked).toBe(true);
    expect(localStorage.getItem("backup.enabled")).toBeNull();
  });
});
