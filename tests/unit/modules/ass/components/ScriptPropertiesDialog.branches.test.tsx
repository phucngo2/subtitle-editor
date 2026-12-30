import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createStore, Provider } from "jotai";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { theme } from "@/config/theme";
import { ScriptPropertiesDialog } from "@/modules/ass/components/ScriptPropertiesDialog";
import { createEmptyScript } from "@/modules/ass/utils/ass";
import { scriptAtom } from "@/modules/ass/state/script";
import { dialogAtom } from "@/state/ui";

describe("ScriptPropertiesDialog with a script that omits optional fields", () => {
  beforeAll(() => {
    // Mantine's Combobox calls scrollIntoView, which jsdom does not implement.
    Element.prototype.scrollIntoView = vi.fn();
  });

  it("shows empty resolution fields and scaling on, then saves only what was typed", async () => {
    const store = createStore();
    store.set(scriptAtom, {
      ...createEmptyScript(),
      info: { Title: "Bare" },
    });
    store.set(dialogAtom, "scriptProperties");
    render(
      <Provider store={store}>
        <MantineProvider theme={theme} env="test">
          <ScriptPropertiesDialog />
        </MantineProvider>
      </Provider>,
    );

    const resX = screen.getByLabelText("Play resolution X", {
      selector: "input",
    }) as HTMLInputElement;
    expect(resX.value).toBe("");
    expect(
      (
        screen.getByRole("switch", {
          name: "Scale border and shadow with play resolution",
        }) as HTMLInputElement
      ).checked,
    ).toBe(true);

    await userEvent.type(resX, "1280");
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));

    const info = store.get(scriptAtom).info;
    expect(info.PlayResX).toBe("1280");
    expect(info.ScaledBorderAndShadow).toBeUndefined();
  });
});
