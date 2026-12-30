import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createStore, Provider } from "jotai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { theme } from "@/config/theme";
import { KaraokeEffectsDialog } from "@/modules/karaoke/components/KaraokeEffectsDialog";
import { createEmptyScript, createSubtitleItem } from "@/modules/ass/utils/ass";
import { scriptAtom } from "@/modules/ass/state/script";
import { dialogAtom, selectedIdsAtom } from "@/state/ui";
import { notify } from "@/helpers/notify";

vi.mock("@/helpers/notify", () => ({ notify: vi.fn() }));
vi.mock("@/modules/styles/utils/fonts", () => ({
  createCanvasTextMeasure:
    () => (text: string, style: Record<string, string>) => ({
      width: text.length * (Number(style.Fontsize) || 20),
      height: Number(style.Fontsize) || 20,
    }),
}));

// Mantine's Textarea and Select rely on browser APIs that jsdom does not provide.
Object.defineProperty(document, "fonts", {
  configurable: true,
  value: new EventTarget(),
});
Element.prototype.scrollIntoView = vi.fn();

const KARAOKE_TEXT = "{\\k50}Hel{\\k50}lo";

const seedStore = (events = [] as ReturnType<typeof createSubtitleItem>[]) => {
  const store = createStore();
  store.set(scriptAtom, {
    ...createEmptyScript(),
    events,
  });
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

const effects = (store: ReturnType<typeof createStore>) =>
  store.get(scriptAtom).events.map((event) => event.effect);

describe("KaraokeEffectsDialog", () => {
  beforeEach(() => {
    vi.mocked(notify).mockClear();
  });

  it("summarises templates, karaoke and generated lines in the script", () => {
    renderDialog(
      seedStore([
        createSubtitleItem({
          start: 0,
          end: 1000,
          comment: true,
          effect: "template syl",
          text: "{\\an5}",
        }),
        createSubtitleItem({ start: 0, end: 1000, text: KARAOKE_TEXT }),
        createSubtitleItem({ start: 0, end: 1000, effect: "fx", text: "x" }),
      ]),
    );

    expect(
      screen.getByText(
        "1 template(s), 1 karaoke line(s) and 1 generated effect line(s) in this script.",
      ),
    ).toBeTruthy();
  });

  it("adds the chosen preset as template comment lines at the top of the script", async () => {
    const store = seedStore([
      createSubtitleItem({ id: "x", start: 0, end: 1000, text: "Plain" }),
    ]);
    renderDialog(store);

    await userEvent.type(
      screen.getByRole("textbox", { name: "Inline-fx (optional)" }),
      "paint",
    );
    await userEvent.click(screen.getByRole("button", { name: "Add template" }));

    const events = store.get(scriptAtom).events;
    expect(events).toHaveLength(2);
    expect(events[0].comment).toBe(true);
    expect(events[0].effect).toBe("template syl noblank fx paint");
    expect(events[1].id).toBe("x");
    expect(store.get(selectedIdsAtom)).toEqual([events[0].id]);
    expect(notify).toHaveBeenCalledWith(
      expect.stringContaining('Added the "Fade in with fill" template'),
    );
  });

  it("uses the preset chosen in the dropdown", async () => {
    const store = seedStore();
    renderDialog(store);

    await userEvent.click(screen.getByRole("combobox", { name: "Preset" }));
    await userEvent.click(await screen.findByText("Pop"));
    await userEvent.click(screen.getByRole("button", { name: "Add template" }));

    expect(store.get(scriptAtom).events[0].comment).toBe(true);
    expect(store.get(scriptAtom).events[0].effect).toBe("template syl noblank");
  });

  it("disables Apply templates until a template exists", () => {
    renderDialog(seedStore());

    expect(
      (
        screen.getByRole("button", {
          name: "Apply templates",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    expect(
      (
        screen.getByRole("button", {
          name: "Remove effects",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
  });

  it("generates effect lines from karaoke lines using a templated style", async () => {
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
        id: "k",
        start: 1000,
        end: 2000,
        text: KARAOKE_TEXT,
      }),
    ]);
    renderDialog(store);

    await userEvent.click(
      screen.getByRole("button", { name: "Apply templates" }),
    );

    const generated = store
      .get(scriptAtom)
      .events.filter((event) => event.effect === "fx");
    expect(generated.length).toBeGreaterThan(0);
    expect(notify).toHaveBeenCalledWith(
      expect.stringMatching(
        /^Generated \d+ effect line\(s\) from 1 karaoke line\(s\)\.$/,
      ),
    );
  });

  it("reports when no karaoke line uses a templated style", async () => {
    const store = seedStore([
      createSubtitleItem({
        start: 0,
        end: 0,
        comment: true,
        effect: "template syl",
        text: "{\\an5}$syl",
      }),
      createSubtitleItem({
        start: 1000,
        end: 2000,
        style: "Other",
        text: KARAOKE_TEXT,
      }),
    ]);
    renderDialog(store);

    await userEvent.click(
      screen.getByRole("button", { name: "Apply templates" }),
    );

    expect(notify).toHaveBeenCalledWith(
      "No karaoke lines use a templated style.",
    );
    expect(effects(store).every((effect) => effect !== "fx")).toBe(true);
  });

  it("removes the generated effect lines", async () => {
    const store = seedStore([
      createSubtitleItem({ start: 0, end: 1000, effect: "fx", text: "A" }),
      createSubtitleItem({ start: 0, end: 1000, text: "Keep" }),
    ]);
    renderDialog(store);

    await userEvent.click(
      screen.getByRole("button", { name: "Remove effects" }),
    );

    expect(store.get(scriptAtom).events.map((e) => e.text)).toEqual(["Keep"]);
    expect(notify).toHaveBeenCalledWith("Removed the generated effect lines.");
  });

  it("closes the dialog from Close", async () => {
    const store = seedStore();
    renderDialog(store);

    await userEvent.click(screen.getByRole("button", { name: "Close" }));

    expect(store.get(dialogAtom)).toBeNull();
  });
});
