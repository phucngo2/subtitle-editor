import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Captions, Pencil } from "lucide-react";
import { describe, expect, it, vi } from "vitest";
import { IconButton } from "../../components/IconButton";
import { theme } from "../../config/theme";

const renderWithTheme = (ui: React.ReactNode) =>
  render(<MantineProvider theme={theme}>{ui}</MantineProvider>);

describe("IconButton", () => {
  it("is labelled for assistive tech and calls onClick", async () => {
    const onClick = vi.fn();
    renderWithTheme(
      <IconButton label="Save" icon={Captions} onClick={onClick} />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("does not call onClick while disabled", async () => {
    const onClick = vi.fn();
    renderWithTheme(
      <IconButton
        label="Delete style"
        icon={Captions}
        onClick={onClick}
        disabled
      />,
    );

    const button = screen.getByRole("button", { name: "Delete style" });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("exposes the pressed state", () => {
    const { rerender } = renderWithTheme(
      <IconButton label="Bold" icon={Pencil} onClick={() => {}} pressed />,
    );
    expect(
      screen.getByRole("button", { name: "Bold" }).getAttribute("aria-pressed"),
    ).toBe("true");

    rerender(
      <MantineProvider theme={theme}>
        <IconButton
          label="Bold"
          icon={Pencil}
          onClick={() => {}}
          pressed={false}
        />
      </MantineProvider>,
    );
    expect(
      screen.getByRole("button", { name: "Bold" }).getAttribute("aria-pressed"),
    ).toBe("false");
  });
});
