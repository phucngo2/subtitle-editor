import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createStore, Provider } from "jotai";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { theme } from "@/config/theme";
import { EffectsDialog } from "@/modules/effects/components/EffectsDialog";
import { createEmptyScript, createSubtitleItem } from "@/modules/ass/utils/ass";
import { scriptAtom } from "@/modules/ass/state/script";
import { dialogAtom, selectedIdsAtom } from "@/state/ui";

const seedStore = (selectedIds: string[] = ["a"]) => {
  const store = createStore();
  store.set(scriptAtom, {
    ...createEmptyScript(),
    events: [
      createSubtitleItem({
        id: "a",
        start: 1000,
        end: 2000,
        text: "{\\b1}One",
        effect: "",
      }),
      createSubtitleItem({
        id: "b",
        start: 3000,
        end: 4000,
        text: "Two",
        effect: "",
      }),
    ],
  });
  store.set(selectedIdsAtom, selectedIds);
  store.set(dialogAtom, "effects");
  return store;
};

const renderDialog = (store: ReturnType<typeof createStore>) =>
  render(
    <Provider store={store}>
      <MantineProvider theme={theme} env="test">
        <EffectsDialog />
      </MantineProvider>
    </Provider>,
  );

const chooseEffect = async (label: string) => {
  await userEvent.click(
    screen.getByLabelText("Effect field", { selector: "input" }),
  );
  await userEvent.click(screen.getByRole("option", { name: label }));
};

const typeInto = async (name: string, value: string) => {
  const input = screen.getByRole("textbox", { name });
  await userEvent.clear(input);
  await userEvent.type(input, value);
};

const applyButton = () =>
  screen.getByRole("button", { name: "Apply" }) as HTMLButtonElement;

describe("EffectsDialog", () => {
  beforeAll(() => {
    // Mantine's Combobox calls scrollIntoView, which jsdom does not implement.
    Element.prototype.scrollIntoView = vi.fn();
  });

  it("disables Apply until an effect, fade or move is chosen", async () => {
    renderDialog(seedStore());

    expect(applyButton().disabled).toBe(true);
    await userEvent.click(screen.getByRole("switch", { name: /Set fade/ }));
    expect(applyButton().disabled).toBe(false);
  });

  it("sets a banner effect on the selected subtitles only", async () => {
    const store = seedStore(["a"]);
    renderDialog(store);

    await chooseEffect("Banner");
    await typeInto("Delay", "25");
    await userEvent.click(
      screen.getByRole("switch", { name: "Left to right" }),
    );
    await userEvent.click(applyButton());

    const [first, second] = store.get(scriptAtom).events;
    expect(first.effect).toBe("Banner;25;1");
    expect(second.effect).toBe("");
    expect(store.get(dialogAtom)).toBeNull();
  });

  it("applies a scroll effect to every subtitle when the scope is All", async () => {
    const store = seedStore(["a"]);
    renderDialog(store);

    await userEvent.click(screen.getByRole("radio", { name: "All" }));
    await chooseEffect("Scroll down");
    await typeInto("Y1", "10");
    await typeInto("Y2", "300");
    await typeInto("Delay", "4");
    await userEvent.click(applyButton());

    const [first, second] = store.get(scriptAtom).events;
    expect(first.effect).toBe("scroll down;10;300;4");
    expect(second.effect).toBe("scroll down;10;300;4");
  });

  it("clears the effect field with the None option", async () => {
    const store = seedStore(["a"]);
    store.set(scriptAtom, {
      ...store.get(scriptAtom),
      events: store
        .get(scriptAtom)
        .events.map((event) => ({ ...event, effect: "Banner;0;0" })),
    });
    renderDialog(store);

    await chooseEffect("None");
    await userEvent.click(applyButton());

    expect(store.get(scriptAtom).events.map((e) => e.effect)).toEqual([
      "",
      "Banner;0;0",
    ]);
  });

  it("adds a fade tag with the chosen durations", async () => {
    const store = seedStore(["a"]);
    renderDialog(store);

    await userEvent.click(screen.getByRole("switch", { name: /Set fade/ }));
    await typeInto("Fade in", "300");
    await typeInto("Fade out", "150");
    await userEvent.click(applyButton());

    const [first, second] = store.get(scriptAtom).events;
    expect(first.text).toBe("{\\fad(300,150)}{\\b1}One");
    expect(second.text).toBe("Two");
  });

  it("adds a move tag from the entered coordinates", async () => {
    const store = seedStore(["a"]);
    renderDialog(store);

    await userEvent.click(screen.getByRole("switch", { name: /Set move/ }));
    await typeInto("From X", "10");
    await typeInto("From Y", "20");
    await typeInto("To X", "300");
    await typeInto("To Y", "400");
    await userEvent.click(applyButton());

    expect(store.get(scriptAtom).events[0].text).toBe(
      "{\\move(10,20,300,400)}{\\b1}One",
    );
  });

  it("disables the Selected scope and reports the subtitles affected when nothing is selected", async () => {
    renderDialog(seedStore([]));

    expect(
      (screen.getByRole("radio", { name: "Selected" }) as HTMLInputElement)
        .disabled,
    ).toBe(true);
    expect(screen.getByText("2 subtitle(s) will be affected.")).toBeTruthy();

    await chooseEffect("Banner");
    expect(applyButton().disabled).toBe(false);
  });

  it("closes without changes when cancelled", async () => {
    const store = seedStore(["a"]);
    renderDialog(store);

    await chooseEffect("Scroll up");
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(store.get(dialogAtom)).toBeNull();
    expect(store.get(scriptAtom).events[0].effect).toBe("");
  });
});
