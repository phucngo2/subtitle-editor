import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { theme } from "@/config/theme";
import { ResampleForm } from "@/modules/tools/components/ResampleForm";
import { createEmptyScript } from "@/modules/ass/utils/ass";

const renderForm = () => {
  const onApply = vi.fn();
  const onClose = vi.fn();
  render(
    <MantineProvider theme={theme}>
      <ResampleForm
        script={createEmptyScript()}
        videoResolution={null}
        onApply={onApply}
        onClose={onClose}
      />
    </MantineProvider>,
  );
  return { onApply, onClose };
};

const symmetrical = () =>
  screen.getByRole("checkbox", { name: "Symmetrical" }) as HTMLInputElement;

describe("ResampleForm margin offsets", () => {
  it("treats a cleared offset as zero for it and its symmetrical pair", async () => {
    renderForm();

    await userEvent.click(screen.getByRole("radio", { name: "Manual" }));
    await userEvent.type(
      screen.getByRole("textbox", { name: "Left offset" }),
      "5",
    );
    expect(
      screen.getByText(/Offsets: left 5, right 5, top 0, bottom 0 px\./),
    ).toBeTruthy();

    await userEvent.clear(screen.getByRole("textbox", { name: "Left offset" }));

    expect(
      screen.getByText(/Offsets: left 0, right 0, top 0, bottom 0 px\./),
    ).toBeTruthy();
  });

  it("keeps each side independent while Symmetrical is off, then copies on re-check", async () => {
    renderForm();

    await userEvent.click(screen.getByRole("radio", { name: "Manual" }));
    await userEvent.click(symmetrical());
    expect(symmetrical().checked).toBe(false);

    await userEvent.type(
      screen.getByRole("textbox", { name: "Top offset" }),
      "10",
    );
    expect(
      screen.getByText(/Offsets: left 0, right 0, top 10, bottom 0 px\./),
    ).toBeTruthy();

    await userEvent.type(
      screen.getByRole("textbox", { name: "Left offset" }),
      "7",
    );
    expect(
      screen.getByText(/Offsets: left 7, right 0, top 10, bottom 0 px\./),
    ).toBeTruthy();

    await userEvent.click(symmetrical());
    expect(
      screen.getByText(/Offsets: left 7, right 7, top 10, bottom 10 px\./),
    ).toBeTruthy();
  });
});
