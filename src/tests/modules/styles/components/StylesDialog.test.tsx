import { MantineProvider } from "@mantine/core";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createStore, Provider } from "jotai";
import { describe, expect, it, beforeAll, vi } from "vitest";
import { theme } from "@/config/theme";
import { StylesDialog } from "@/modules/styles/components/StylesDialog";
import { dialogAtom } from "@/state/ui";
import { scriptAtom } from "@/modules/ass/state/script";
import { createEmptyScript, createSubtitleItem } from "@/modules/ass/utils/ass";
import { createStyle } from "@/modules/styles/utils/styles";

const seedStore = () => {
  const store = createStore();
  const base = createEmptyScript();
  store.set(scriptAtom, {
    ...base,
    styles: [base.styles[0], createStyle("Alt")],
    events: [
      createSubtitleItem({ id: "a", start: 0, end: 1000, text: "One" }),
      createSubtitleItem({ id: "b", start: 1000, end: 2000, text: "Two" }),
    ],
  });
  return store;
};

const renderDialog = (store = seedStore()) => {
  render(
    <Provider store={store}>
      <MantineProvider theme={theme} env="test">
        <StylesDialog />
      </MantineProvider>
    </Provider>,
  );
  return store;
};

const styleNameInput = () =>
  screen.getByRole("textbox", { name: "Style name" }) as HTMLInputElement;

describe("StylesDialog", () => {
  beforeAll(() => {
    // Mantine's Combobox calls scrollIntoView, which jsdom does not implement.
    Element.prototype.scrollIntoView = vi.fn();
  });

  it("shows how many subtitles use the selected style", () => {
    renderDialog();

    expect(screen.getByText("Used by 2 subtitle(s).")).toBeTruthy();
  });

  it("renames a style and updates the subtitles that use it", async () => {
    const store = renderDialog();

    await userEvent.clear(styleNameInput());
    await userEvent.type(styleNameInput(), "Main");
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));

    const script = store.get(scriptAtom);
    expect(script.styles.map((style) => style.Name)).toEqual(["Main", "Alt"]);
    expect(script.events.map((event) => event.style)).toEqual(["Main", "Main"]);
  });

  it("rejects a blank style name and keeps the stored style", async () => {
    const store = renderDialog();

    await userEvent.clear(styleNameInput());
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));

    expect(screen.getByRole("alert").textContent).toContain(
      "Enter a style name without commas or line breaks.",
    );
    expect(store.get(scriptAtom).styles[0].Name).toBe("Default");
  });

  it("rejects an out-of-range font size instead of clamping it", async () => {
    const store = renderDialog();
    const storedFontSize = store.get(scriptAtom).styles[0].Fontsize;
    const fontSize = screen.getByRole("textbox", { name: "Font size" });

    await userEvent.clear(fontSize);
    await userEvent.type(fontSize, "2000");
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));

    expect(screen.getByRole("alert").textContent).toBe(
      "Font size must be between 1 and 1000.",
    );
    expect(store.get(scriptAtom).styles[0].Fontsize).toBe(storedFontSize);
  });

  it("makes Apply the submit button of the form holding the fields", () => {
    renderDialog();
    const apply = screen.getByRole("button", { name: "Apply" });

    // Enter in a field triggers implicit submission through this button.
    expect(apply.getAttribute("type")).toBe("submit");
    expect((apply as HTMLButtonElement).form).toBe(styleNameInput().form);
  });

  it("applies the style when the form is submitted", async () => {
    const store = renderDialog();

    await userEvent.clear(styleNameInput());
    await userEvent.type(styleNameInput(), "Main");
    fireEvent.submit(styleNameInput().form!);

    expect(store.get(scriptAtom).styles[0].Name).toBe("Main");
  });

  it("toggles bold on and saves it as an ASS flag", async () => {
    const store = renderDialog();

    await userEvent.click(screen.getByRole("button", { name: "Bold" }));
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));

    expect(store.get(scriptAtom).styles[0].Bold).toBe("-1");
  });

  it("creates a new style from the form and selects it", async () => {
    const store = renderDialog();

    await userEvent.click(screen.getByRole("button", { name: "New style" }));
    expect(styleNameInput().value).toBe("New style");
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));

    expect(store.get(scriptAtom).styles.map((style) => style.Name)).toEqual([
      "Default",
      "Alt",
      "New style",
    ]);
  });

  it("discards an unsaved new style and closes the dialog on Cancel", async () => {
    const store = seedStore();
    store.set(dialogAtom, "styles");
    renderDialog(store);

    await userEvent.click(screen.getByRole("button", { name: "New style" }));
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(store.get(scriptAtom).styles).toHaveLength(2);
    expect(store.get(dialogAtom)).toBeNull();
  });

  it("resets unapplied edits with Reset form", async () => {
    renderDialog();

    await userEvent.clear(styleNameInput());
    await userEvent.type(styleNameInput(), "Changed");
    expect(styleNameInput().value).toBe("Changed");
    await userEvent.click(screen.getByRole("button", { name: "Reset form" }));

    expect(styleNameInput().value).toBe("Default");
  });

  it("duplicates the selected style under a unique name", async () => {
    const store = renderDialog();

    await userEvent.click(
      screen.getByRole("button", { name: "Duplicate style" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));

    expect(store.get(scriptAtom).styles.map((style) => style.Name)).toContain(
      "Default copy",
    );
  });

  it("deletes a used style and leaves its subtitles unstyled", async () => {
    const store = renderDialog();

    await userEvent.click(screen.getByRole("button", { name: "Delete style" }));

    const script = store.get(scriptAtom);
    expect(script.styles.map((style) => style.Name)).toEqual(["Alt"]);
    expect(script.events.map((event) => event.style)).toEqual(["", ""]);
  });
  it("switches to another preset and shows its usage", async () => {
    renderDialog();

    await userEvent.click(
      screen.getByRole("combobox", { name: "Style Presets" }),
    );
    await userEvent.click(await screen.findByRole("option", { name: "Alt" }));

    expect(styleNameInput().value).toBe("Alt");
    expect(screen.getByText("Used by 0 subtitle(s).")).toBeTruthy();
  });

  it("saves the opaque box and alignment choices", async () => {
    const store = renderDialog();

    await userEvent.click(screen.getByRole("checkbox", { name: "Opaque box" }));
    await userEvent.click(screen.getByRole("radio", { name: "Top centre" }));
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));

    const style = store.get(scriptAtom).styles[0];
    expect(style.BorderStyle).toBe("3");
    expect(style.Alignment).toBe("8");
  });

  it("deletes a style that no subtitle uses without a replacement", async () => {
    const store = renderDialog();

    await userEvent.click(
      screen.getByRole("combobox", { name: "Style Presets" }),
    );
    await userEvent.click(await screen.findByRole("option", { name: "Alt" }));
    await userEvent.click(screen.getByRole("button", { name: "Delete style" }));

    expect(store.get(scriptAtom).styles.map((style) => style.Name)).toEqual([
      "Default",
    ]);
  });

  it("redoes a change that was undone", async () => {
    const store = renderDialog();

    await userEvent.click(screen.getByRole("button", { name: "Bold" }));
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(store.get(scriptAtom).styles[0].Bold).not.toBe("-1");

    await userEvent.click(screen.getByRole("button", { name: "Redo" }));
    expect(store.get(scriptAtom).styles[0].Bold).toBe("-1");
  });

  it("previews italic, underline and strikeout as they are toggled", async () => {
    renderDialog();

    await userEvent.click(screen.getByRole("button", { name: "Italic" }));
    await userEvent.click(screen.getByRole("button", { name: "Underline" }));
    await userEvent.click(screen.getByRole("button", { name: "Strikeout" }));

    const sample = screen.getByText(
      "The quick brown fox jumps over the lazy dog.",
    );
    expect(sample.style.fontStyle).toBe("italic");
    expect(sample.style.textDecoration).toContain("underline");
    expect(sample.style.textDecoration).toContain("line-through");
  });

  it("rejects a text color that is not a valid ASS color", async () => {
    const store = renderDialog();

    const color = screen.getByRole("textbox", { name: "Text color" });
    await userEvent.clear(color);
    await userEvent.type(color, "not-a-color");
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));

    expect(screen.getByRole("alert").textContent).toContain(
      "Use an ASS color in &HAABBGGRR format.",
    );
    expect(store.get(scriptAtom).styles[0].PrimaryColour).toBe(
      createEmptyScript().styles[0].PrimaryColour,
    );
  });

  it("saves a font family picked from the list", async () => {
    const store = renderDialog();

    await userEvent.click(
      screen.getByRole("combobox", { name: "Font family" }),
    );
    await userEvent.click(
      await screen.findByRole("option", { name: "Calibri" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));

    expect(store.get(scriptAtom).styles[0].Fontname).toBe("Calibri");
  });

  it("undoes the last applied style change", async () => {
    const store = renderDialog();

    await userEvent.clear(styleNameInput());
    await userEvent.type(styleNameInput(), "Main");
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(store.get(scriptAtom).styles[0].Name).toBe("Main");

    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(store.get(scriptAtom).styles[0].Name).toBe("Default");
  });
});
