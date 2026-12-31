import { Checkbox, CloseButton, MantineProvider, Select } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FONT_FAMILIES } from "@/modules/styles/config/fonts";
import { EDIT_ITEMS, NAV_ITEMS, TOOL_ITEMS } from "@/config/navigation";
import { createAppTheme, theme } from "@/config/theme";

describe("navigation config", () => {
  it("covers every dialog id exactly once across the nav and edit menus", () => {
    const ids = [...NAV_ITEMS, ...EDIT_ITEMS, ...TOOL_ITEMS].map(
      (item) => item.id,
    );
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.sort()).toEqual([
      "advancedSelect",
      "colorPicker",
      "effects",
      "find",
      "fontCollector",
      "fontsCheck",
      "gaps",
      "goTo",
      "kanjiTimer",
      "karaokeBulk",
      "karaokeEffects",
      "lead",
      "macros",
      "postProcess",
      "resample",
      "selectStyle",
      "settings",
      "shift",
      "styles",
      "stylingAssistant",
      "tags",
      "translation",
    ]);
  });
});

describe("font list", () => {
  it("has no duplicate families, so the style font picker shows each once", () => {
    expect(new Set(FONT_FAMILIES).size).toBe(FONT_FAMILIES.length);
  });
});

describe("theme component defaults", () => {
  const renderThemed = (ui: React.ReactNode) =>
    render(<MantineProvider theme={theme}>{ui}</MantineProvider>);

  it("adds a chevron icon to every Select", () => {
    const { container } = renderThemed(
      <Select label="Font" data={["Arial"]} />,
    );

    expect(container.querySelector(".lucide-chevron-down")).not.toBeNull();
  });

  it("shows a check mark only on checkboxes that are checked", () => {
    const { container } = renderThemed(
      <Checkbox label="Start" checked onChange={() => {}} />,
    );
    expect(container.querySelector(".lucide-check")).not.toBeNull();
    expect(container.querySelector(".lucide-minus")).toBeNull();
  });

  it("shows a minus icon on indeterminate checkboxes", () => {
    const { container } = renderThemed(
      <Checkbox label="Start" indeterminate onChange={() => {}} />,
    );
    expect(container.querySelector(".lucide-minus")).not.toBeNull();
  });

  it("gives CloseButton an X icon", () => {
    renderThemed(<CloseButton aria-label="Close" />);
    expect(
      screen.getByRole("button", { name: "Close" }).querySelector(".lucide-x"),
    ).not.toBeNull();
  });
});

describe("control size setting", () => {
  it("maps Default and Large to Mantine xs and sm for buttons", () => {
    const buttonSize = (size: "default" | "large") =>
      createAppTheme(size).components?.Button?.defaultProps?.size;

    expect(buttonSize("default")).toBe("xs");
    expect(buttonSize("large")).toBe("sm");
  });
});
