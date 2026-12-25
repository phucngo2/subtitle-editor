import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import packageJson from "../../../package.json";
import { SettingsDialog } from "../../components/dialogs/SettingsDialog";
import { theme } from "../../config/theme";

describe("SettingsDialog", () => {
  it("shows the app version", () => {
    render(
      <MantineProvider theme={theme}>
        <SettingsDialog />
      </MantineProvider>,
    );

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
});
