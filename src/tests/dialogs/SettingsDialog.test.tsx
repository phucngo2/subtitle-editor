import { MantineProvider } from "@mantine/core";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import packageJson from "../../../package.json";
import { SettingsDialog } from "../../components/dialogs/SettingsDialog";
import { theme } from "../../config/theme";

describe("SettingsDialog", () => {
  it("shows the app version in the Updates section", async () => {
    render(
      <MantineProvider theme={theme}>
        <SettingsDialog />
      </MantineProvider>,
    );

    await userEvent.click(screen.getByText("Updates"));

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

    await userEvent.click(screen.getByText("Updates"));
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

    await userEvent.click(screen.getByText("Updates"));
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

  it("shows the subtitle settings under the Subtitles section", async () => {
    render(
      <MantineProvider theme={theme}>
        <SettingsDialog />
      </MantineProvider>,
    );

    await userEvent.click(screen.getByText("Subtitles"));

    expect(
      screen.getByText("Reading speed (characters per second)"),
    ).toBeTruthy();
  });
});
