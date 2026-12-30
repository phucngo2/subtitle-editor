import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { theme } from "@/config/theme";
import { ResampleForm } from "@/modules/tools/components/ResampleForm";
import { createEmptyScript } from "@/modules/ass/utils/ass";
import type { AssScript } from "@/modules/ass/utils/types";

const script: AssScript = createEmptyScript(); // 1920 x 1080

const renderForm = (videoResolution: { x: number; y: number } | null) => {
  const onApply = vi.fn();
  const onClose = vi.fn();
  render(
    <MantineProvider theme={theme}>
      <ResampleForm
        script={script}
        videoResolution={videoResolution}
        onApply={onApply}
        onClose={onClose}
      />
    </MantineProvider>,
  );
  return { onApply, onClose };
};

const applyButton = () =>
  screen.getByRole("button", { name: "Apply" }) as HTMLButtonElement;
const destinationWidth = () =>
  screen.getByRole("textbox", { name: "Destination width" });

describe("ResampleForm", () => {
  it("cannot apply when the destination matches the script resolution", () => {
    renderForm(null);

    expect(screen.getByText(/Scale 1\.000 × 1\.000\./)).toBeTruthy();
    expect(applyButton().disabled).toBe(true);
  });

  it("rescales the script to the video resolution with added borders", async () => {
    const { onApply, onClose } = renderForm({ x: 1280, y: 720 });

    expect(screen.getByText(/Scale 0\.667 × 0\.667\./)).toBeTruthy();
    expect(applyButton().disabled).toBe(false);
    await userEvent.click(applyButton());

    const applied = onApply.mock.calls[0][0] as AssScript;
    expect(applied.info.PlayResX).toBe("1280");
    expect(applied.info.PlayResY).toBe("720");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("sets the destination from the video with the From video button", async () => {
    renderForm({ x: 1280, y: 720 });

    await userEvent.clear(destinationWidth());
    await userEvent.type(destinationWidth(), "960");
    expect(screen.getByText(/Scale 0\.500 × 0\.500\./)).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: "From video" }));
    expect(screen.getByText(/Scale 0\.667 × 0\.667\./)).toBeTruthy();
  });

  it("disables From video when no video is loaded", () => {
    renderForm(null);

    expect(
      (
        screen.getByRole("button", {
          name: "From video",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
  });

  it("changes the scale when the aspect ratio mode changes", async () => {
    renderForm({ x: 1280, y: 720 });

    await userEvent.clear(destinationWidth());
    await userEvent.type(destinationWidth(), "960");
    await userEvent.click(screen.getByRole("radio", { name: "Stretch" }));

    expect(screen.getByText(/Scale 0\.500 × 0\.667\./)).toBeTruthy();
  });

  it("blocks Apply while a source dimension is invalid", async () => {
    renderForm({ x: 1280, y: 720 });

    await userEvent.clear(
      screen.getByRole("textbox", { name: "Source width" }),
    );

    expect(applyButton().disabled).toBe(true);
  });

  it("applies manual offsets to all sides when symmetrical", async () => {
    renderForm(null);

    await userEvent.click(screen.getByRole("radio", { name: "Manual" }));
    await userEvent.type(
      screen.getByRole("textbox", { name: "Top offset" }),
      "10",
    );

    expect(
      screen.getByText(/Offsets: left 0, right 0, top 10, bottom 10 px\./),
    ).toBeTruthy();
    expect(
      (
        screen.getByRole("textbox", {
          name: "Bottom offset",
        }) as HTMLInputElement
      ).value,
    ).toBe("10 px");
  });

  it("keeps the margin offsets disabled outside manual mode", () => {
    renderForm({ x: 1280, y: 720 });

    expect(
      (screen.getByRole("textbox", { name: "Top offset" }) as HTMLInputElement)
        .disabled,
    ).toBe(true);
  });
});
