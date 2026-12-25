import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { NumberField } from "../../components/NumberField";
import { theme } from "../../config/theme";

const ControlledNumberField = ({
  initial,
  min,
  max,
  readOnly,
  hideControls,
  onChange,
}: {
  initial: number;
  min?: number;
  max?: number;
  readOnly?: boolean;
  hideControls?: boolean;
  onChange?: (value: number | string) => void;
}) => {
  const [value, setValue] = useState<number | string>(initial);
  return (
    <NumberField
      label="Font size"
      value={value}
      min={min}
      max={max}
      readOnly={readOnly}
      hideControls={hideControls}
      onChange={(next) => {
        setValue(next);
        onChange?.(next);
      }}
    />
  );
};

const renderField = (ui: React.ReactNode) =>
  render(<MantineProvider theme={theme}>{ui}</MantineProvider>);

const isDisabled = (name: string) =>
  (screen.getByRole("button", { name }) as HTMLButtonElement).disabled;

describe("NumberField", () => {
  it("steps the value up and down with the controls", async () => {
    const onChange = vi.fn();
    renderField(<ControlledNumberField initial={10} onChange={onChange} />);

    const input = screen.getByRole("textbox", { name: "Font size" });
    await userEvent.click(
      screen.getByRole("button", { name: "Increase value" }),
    );
    expect((input as HTMLInputElement).value).toBe("11");

    await userEvent.click(
      screen.getByRole("button", { name: "Decrease value" }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Decrease value" }),
    );
    expect((input as HTMLInputElement).value).toBe("9");
    expect(onChange).toHaveBeenLastCalledWith(9);
  });

  it("disables the increase control at max and the decrease control at min", () => {
    renderField(<ControlledNumberField initial={5} min={5} max={5} />);

    expect(isDisabled("Increase value")).toBe(true);
    expect(isDisabled("Decrease value")).toBe(true);
  });

  it("disables both controls when read only", () => {
    renderField(<ControlledNumberField initial={5} readOnly />);

    expect(isDisabled("Increase value")).toBe(true);
    expect(isDisabled("Decrease value")).toBe(true);
  });

  it("omits the step controls when hideControls is set", () => {
    renderField(<ControlledNumberField initial={5} hideControls />);

    expect(screen.queryByRole("button", { name: "Increase value" })).toBeNull();
    expect(screen.getByRole("textbox", { name: "Font size" })).toBeTruthy();
  });
});
