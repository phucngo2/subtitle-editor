import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createStore, Provider } from "jotai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { theme } from "@/config/theme";
import { TranslationAssistantDialog } from "@/modules/tools/components/TranslationAssistantDialog";
import { createEmptyScript, createSubtitleItem } from "@/modules/ass/utils/ass";
import { scriptAtom } from "@/modules/ass/state/script";
import { autoPlayOnCommitAtom } from "@/modules/timeline/state/timelineDisplay";
import {
  dialogAtom,
  mediaRequestAtom,
  revealAtom,
  selectedIdsAtom,
} from "@/state/ui";
import { notify } from "@/helpers/notify";

vi.mock("@/helpers/notify", () => ({ notify: vi.fn() }));

// Autosize textareas subscribe to document.fonts, which jsdom does not provide.
Object.defineProperty(document, "fonts", {
  configurable: true,
  value: new EventTarget(),
});

const seedStore = ({
  selectedIds = [],
  events,
}: {
  selectedIds?: string[];
  events?: ReturnType<typeof createSubtitleItem>[];
} = {}) => {
  const store = createStore();
  store.set(scriptAtom, {
    ...createEmptyScript(),
    events: events ?? [
      createSubtitleItem({
        id: "c",
        start: 0,
        end: 500,
        text: "Note",
        comment: true,
      }),
      createSubtitleItem({
        id: "a",
        start: 1000,
        end: 2000,
        style: "Sign",
        name: "Narrator",
        text: "{\\an8}Hello",
      }),
      createSubtitleItem({ id: "b", start: 3000, end: 4000, text: "World" }),
    ],
  });
  store.set(selectedIdsAtom, selectedIds);
  store.set(dialogAtom, "translation");
  store.set(autoPlayOnCommitAtom, false);
  return store;
};

const renderDialog = (store: ReturnType<typeof createStore>) =>
  render(
    <Provider store={store}>
      <MantineProvider theme={theme}>
        <TranslationAssistantDialog />
      </MantineProvider>
    </Provider>,
  );

const translationInput = () =>
  screen.getByRole("textbox", { name: "Translation" }) as HTMLTextAreaElement;

const textOf = (store: ReturnType<typeof createStore>, id: string) =>
  store.get(scriptAtom).events.find((event) => event.id === id)?.text;

describe("TranslationAssistantDialog", () => {
  beforeEach(() => {
    vi.mocked(notify).mockClear();
  });

  it("starts on the active line and skips comment lines", () => {
    const store = seedStore({ selectedIds: ["b"] });
    renderDialog(store);

    expect(screen.getByText("Line 2 of 2")).toBeTruthy();
    expect(screen.getByText("Default")).toBeTruthy();
    expect(
      (screen.getByRole("textbox", { name: "Original" }) as HTMLTextAreaElement)
        .value,
    ).toBe("World");
  });

  it("shows the style and speaker name of the line", () => {
    renderDialog(seedStore());

    expect(screen.getByText("Sign · Narrator")).toBeTruthy();
    expect(
      (screen.getByRole("textbox", { name: "Original" }) as HTMLTextAreaElement)
        .value,
    ).toBe("{\\an8}Hello");
  });

  it("commits the translation keeping override tags, then moves to the next line", async () => {
    const store = seedStore();
    renderDialog(store);

    await userEvent.type(translationInput(), "Bonjour");
    await userEvent.click(screen.getByRole("button", { name: "Commit" }));

    expect(textOf(store, "a")).toBe("{\\an8}Bonjour");
    expect(screen.getByText("Line 2 of 2")).toBeTruthy();
    expect(store.get(selectedIdsAtom)).toEqual(["b"]);
    expect(store.get(revealAtom)).toEqual({ id: "b" });
    expect(translationInput().value).toBe("");
  });

  it("commits on Enter and keeps the original text when the translation is empty", async () => {
    const store = seedStore();
    renderDialog(store);

    await userEvent.click(translationInput());
    await userEvent.keyboard("{Enter}");

    expect(textOf(store, "a")).toBe("{\\an8}Hello");
    expect(screen.getByText("Line 2 of 2")).toBeTruthy();
  });

  it("adds a line break on Shift+Enter instead of committing", async () => {
    renderDialog(seedStore());

    await userEvent.type(translationInput(), "one{Shift>}{Enter}{/Shift}two");

    expect(translationInput().value).toBe("one\ntwo");
    expect(screen.getByText("Line 1 of 2")).toBeTruthy();
  });

  it("closes with a notice after committing the last line", async () => {
    const store = seedStore({ selectedIds: ["b"] });
    renderDialog(store);

    await userEvent.type(translationInput(), "Monde");
    await userEvent.click(screen.getByRole("button", { name: "Commit" }));

    expect(textOf(store, "b")).toBe("Monde");
    expect(notify).toHaveBeenCalledWith("Reached the last line.");
    expect(store.get(dialogAtom)).toBeNull();
  });

  it("moves between lines with Previous and Skip without changing text", async () => {
    const store = seedStore();
    renderDialog(store);

    const previous = screen.getByRole("button", { name: "Previous" });
    expect((previous as HTMLButtonElement).disabled).toBe(true);

    await userEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(screen.getByText("Line 2 of 2")).toBeTruthy();
    expect((previous as HTMLButtonElement).disabled).toBe(false);
    expect(
      (screen.getByRole("button", { name: "Skip" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);

    await userEvent.click(previous);
    expect(screen.getByText("Line 1 of 2")).toBeTruthy();
    expect(textOf(store, "a")).toBe("{\\an8}Hello");
  });

  it("fills the translation with the original text on Insert original", async () => {
    renderDialog(seedStore());

    await userEvent.click(
      screen.getByRole("button", { name: "Insert original" }),
    );

    expect(translationInput().value).toBe("Hello");
  });

  it("requests playback of the current line on Play line", async () => {
    const store = seedStore();
    renderDialog(store);

    await userEvent.click(screen.getByRole("button", { name: "Play line" }));

    expect(store.get(mediaRequestAtom)).toEqual({
      kind: "play",
      start: 1000,
      end: 2000,
    });
  });

  it("plays each line when moving to it if auto-play is enabled", async () => {
    const store = seedStore();
    renderDialog(store);

    await userEvent.click(
      screen.getByRole("checkbox", {
        name: "Play each line when moving to it",
      }),
    );
    expect(store.get(autoPlayOnCommitAtom)).toBe(true);

    await userEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(store.get(mediaRequestAtom)).toEqual({
      kind: "play",
      start: 3000,
      end: 4000,
    });
  });

  it("closes the dialog from Close", async () => {
    const store = seedStore();
    renderDialog(store);

    await userEvent.click(screen.getByRole("button", { name: "Close" }));

    expect(store.get(dialogAtom)).toBeNull();
  });

  it("explains when there are no lines to translate", async () => {
    const store = seedStore({
      events: [
        createSubtitleItem({ id: "c", start: 0, end: 500, comment: true }),
      ],
    });
    renderDialog(store);

    expect(
      screen.getByText(
        "There are no lines to translate. Comment lines are skipped.",
      ),
    ).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(store.get(dialogAtom)).toBeNull();
  });
});
