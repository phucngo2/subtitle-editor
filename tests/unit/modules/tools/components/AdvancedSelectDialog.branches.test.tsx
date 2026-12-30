import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createStore, Provider } from "jotai";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { theme } from "@/config/theme";
import { AdvancedSelectDialog } from "@/modules/tools/components/AdvancedSelectDialog";
import { createEmptyScript, createSubtitleItem } from "@/modules/ass/utils/ass";
import { scriptAtom } from "@/modules/ass/state/script";
import { dialogAtom, selectedIdsAtom } from "@/state/ui";

vi.mock("@/helpers/notify", () => ({ notify: vi.fn() }));

const seedStore = () => {
  const store = createStore();
  store.set(scriptAtom, {
    ...createEmptyScript(),
    events: [
      createSubtitleItem({ id: "a", start: 0, end: 1000, text: "Hello" }),
      createSubtitleItem({
        id: "b",
        start: 2000,
        end: 3000,
        style: "Sign",
        layer: 1,
        text: "World",
      }),
    ],
  });
  store.set(selectedIdsAtom, []);
  store.set(dialogAtom, "advancedSelect");
  return store;
};

const renderDialog = (store: ReturnType<typeof createStore>) =>
  render(
    <Provider store={store}>
      <MantineProvider theme={theme}>
        <AdvancedSelectDialog />
      </MantineProvider>
    </Provider>,
  );

const selectButton = () =>
  screen.getByRole("button", { name: "Select" }) as HTMLButtonElement;

describe("AdvancedSelectDialog filter clearing", () => {
  beforeAll(() => {
    // Mantine's Select scrolls the highlighted option into view, which jsdom does not implement.
    Element.prototype.scrollIntoView = vi.fn();
  });

  it("drops the style filter when the chosen style is deselected", async () => {
    renderDialog(seedStore());
    const style = screen.getByRole("combobox", { name: "Style" });

    await userEvent.click(style);
    await userEvent.click(await screen.findByText("Sign"));
    expect(selectButton().disabled).toBe(false);

    await userEvent.click(style);
    await userEvent.click(await screen.findByText("Sign"));

    expect(selectButton().disabled).toBe(true);
  });

  it("stops filtering by layer once the layer field is cleared", async () => {
    renderDialog(seedStore());
    const layer = screen.getByRole("textbox", { name: "Layer" });

    await userEvent.type(layer, "1");
    expect(selectButton().disabled).toBe(false);

    await userEvent.clear(layer);

    expect(selectButton().disabled).toBe(true);
  });
});
