import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createStore, Provider } from "jotai";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { theme } from "@/config/theme";
import { DummyVideoDialog } from "@/modules/media/components/DummyVideoDialog";
import { createEmptyScript } from "@/modules/ass/utils/ass";
import { scriptAtom } from "@/modules/ass/state/script";
import { dialogAtom } from "@/state/ui";

vi.mock("@/modules/media/utils/media", () => ({
  createSilentWav: vi.fn(() => new Blob(["wav"], { type: "audio/wav" })),
}));

beforeAll(() => {
  // Mantine's Combobox calls scrollIntoView, which jsdom does not implement.
  Element.prototype.scrollIntoView = vi.fn();
});

const field = (name: string) =>
  screen.getByLabelText(name, { selector: "input" }) as HTMLInputElement;

describe("DummyVideoDialog size fallbacks", () => {
  it("falls back to 1920 × 1080 when the script's play resolution is not a usable number", () => {
    const store = createStore();
    const base = createEmptyScript();
    store.set(scriptAtom, {
      ...base,
      info: { ...base.info, PlayResX: "0", PlayResY: "abc" },
    });
    store.set(dialogAtom, "dummyVideo");
    render(
      <Provider store={store}>
        <MantineProvider theme={theme} env="test">
          <DummyVideoDialog />
        </MantineProvider>
      </Provider>,
    );

    expect(field("Width").value).toBe("1920");
    expect(field("Height").value).toBe("1080");
  });

  it("keeps the current size when the preset selection is cleared", async () => {
    const store = createStore();
    store.set(scriptAtom, createEmptyScript());
    store.set(dialogAtom, "dummyVideo");
    render(
      <Provider store={store}>
        <MantineProvider theme={theme} env="test">
          <DummyVideoDialog />
        </MantineProvider>
      </Provider>,
    );
    const preset = screen.getByRole("combobox", { name: "Resolution preset" });

    await userEvent.click(preset);
    await userEvent.click(
      await screen.findByRole("option", { name: "1280 × 720 (HD)" }),
    );
    expect(field("Width").value).toBe("1280");

    // Clicking the selected preset again deselects it, which must not change the size.
    await userEvent.click(preset);
    await userEvent.click(
      await screen.findByRole("option", { name: "1280 × 720 (HD)" }),
    );

    expect(field("Width").value).toBe("1280");
    expect(field("Height").value).toBe("720");
  });
});
