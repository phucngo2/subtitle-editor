import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createStore, Provider } from "jotai";
import { describe, expect, it, vi } from "vitest";
import { theme } from "@/config/theme";
import { KaraokeEffectsDialog } from "@/modules/karaoke/components/KaraokeEffectsDialog";
import { createEmptyScript, createSubtitleItem } from "@/modules/ass/utils/ass";
import { scriptAtom } from "@/modules/ass/state/script";
import { dialogAtom, selectedIdsAtom } from "@/state/ui";

vi.mock("@/helpers/notify", () => ({ notify: vi.fn() }));
vi.mock("@/modules/styles/utils/fonts", () => ({
  createCanvasTextMeasure:
    () => (text: string, style: Record<string, string>) => ({
      width: text.length * (Number(style.Fontsize) || 20),
      height: Number(style.Fontsize) || 20,
    }),
}));

// Mantine's Select and Textarea rely on browser APIs that jsdom does not provide.
Object.defineProperty(document, "fonts", {
  configurable: true,
  value: new EventTarget(),
});
Element.prototype.scrollIntoView = vi.fn();

const seedStore = (events: ReturnType<typeof createSubtitleItem>[]) => {
  const store = createStore();
  store.set(scriptAtom, { ...createEmptyScript(), events });
  store.set(selectedIdsAtom, []);
  store.set(dialogAtom, "karaokeEffects");
  return store;
};

const renderDialog = (store: ReturnType<typeof createStore>) =>
  render(
    <Provider store={store}>
      <MantineProvider theme={theme}>
        <KaraokeEffectsDialog />
      </MantineProvider>
    </Provider>,
  );

describe("KaraokeEffectsDialog branches", () => {
  it("lists the lines skipped from a template when generating effects", async () => {
    const store = seedStore([
      createSubtitleItem({
        id: "t",
        start: 0,
        end: 0,
        comment: true,
        effect: "template syl",
        text: "{\\an5}$syl",
      }),
      createSubtitleItem({
        id: "code",
        start: 0,
        end: 0,
        comment: true,
        effect: "code",
        text: "return 1",
      }),
      createSubtitleItem({
        id: "k",
        start: 1000,
        end: 2000,
        text: "{\\k50}Hel{\\k50}lo",
      }),
    ]);
    renderDialog(store);

    await userEvent.click(
      screen.getByRole("button", { name: "Apply templates" }),
    );

    expect(screen.getByText("Some templates were skipped")).toBeTruthy();
    expect(
      screen.getByText("Code lines need Lua and are skipped."),
    ).toBeTruthy();
  });

  it("adds a preset without the noblank flag when its templates are not syllable-based", async () => {
    const store = seedStore([]);
    renderDialog(store);

    await userEvent.click(screen.getByRole("combobox", { name: "Preset" }));
    await userEvent.click(await screen.findByText("Fade the whole line"));
    await userEvent.click(screen.getByRole("button", { name: "Add template" }));

    expect(store.get(scriptAtom).events[0].effect).toBe("template pre-line");
  });
});
