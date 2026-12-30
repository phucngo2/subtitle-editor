import { MantineProvider } from "@mantine/core";
import { fireEvent, render, screen } from "@testing-library/react";
import { getDefaultStore } from "jotai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SubtitlePanel } from "@/modules/subtitles/components/SubtitlePanel";
import { theme } from "@/config/theme";
import { spellCheckAtom } from "@/modules/subtitles/state/spellCheck";
import { showLineFieldsAtom } from "@/modules/subtitles/state/subtitleStats";
import { createSubtitleItem, formatAssTimeMs } from "@/modules/ass/utils/ass";
import type { SubtitleItem } from "@/modules/ass/utils/types";
import { RESET } from "jotai/utils";
import {
  lineLengthWarningAtom,
  showLineBreakTagsAtom,
  softBreakTagAtom,
  tagHelpAtom,
  tagHighlightAtom,
} from "@/modules/settings/state/preferences";
import { findHighlightAtom } from "@/modules/subtitles/state/findHighlight";

const makeItem = (overrides: Partial<SubtitleItem> = {}) =>
  createSubtitleItem({
    id: "a",
    start: 1000,
    end: 3000,
    text: "Hello\\Nthere",
    style: "Default",
    ...overrides,
  });

const renderPanel = (
  overrides: Partial<Parameters<typeof SubtitlePanel>[0]> = {},
) => {
  const props = {
    item: makeItem(),
    styleNames: ["Default", "Sans"],
    selectedStyle: "Default",
    onStyleChange: vi.fn(),
    onChange: vi.fn(),
    onSelectionChange: vi.fn(),
    actorNames: ["Alice"],
    onStepSelection: vi.fn(),
    onInsertFollowing: vi.fn(),
    ...overrides,
  };
  render(
    <MantineProvider theme={theme}>
      <SubtitlePanel {...props} />
    </MantineProvider>,
  );
  return props;
};

const timeInput = (label: "Start" | "End") =>
  screen.getByLabelText(label) as HTMLInputElement;

const textarea = () =>
  screen.getByPlaceholderText(
    "Select a subtitle to edit its text and timing.",
  ) as HTMLTextAreaElement;

describe("SubtitlePanel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  beforeEach(() => {
    // Mantine's autosize textarea subscribes to document.fonts, which jsdom does not provide.
    Object.defineProperty(document, "fonts", {
      value: new EventTarget(),
      configurable: true,
    });
    // Mantine's Select scrolls the highlighted option into view, which jsdom does not implement.
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    getDefaultStore().set(lineLengthWarningAtom, RESET);
    getDefaultStore().set(softBreakTagAtom, RESET);
    getDefaultStore().set(showLineBreakTagsAtom, RESET);
    getDefaultStore().set(tagHelpAtom, RESET);
    getDefaultStore().set(tagHighlightAtom, RESET);
    getDefaultStore().set(findHighlightAtom, null);
  });

  it("disables every field and shows the placeholder when nothing is selected", () => {
    renderPanel({ item: null, selectedStyle: null });

    expect(timeInput("Start").disabled).toBe(true);
    expect(timeInput("End").disabled).toBe(true);
    expect(textarea().disabled).toBe(true);
    expect(
      screen.getByRole("button", { name: "Bold" }).hasAttribute("disabled"),
    ).toBe(true);
    expect(timeInput("Start").value).toBe(formatAssTimeMs(0));
  });

  it("shows ASS line breaks as newlines and the total character count", () => {
    getDefaultStore().set(showLineBreakTagsAtom, false);
    renderPanel();

    expect(textarea().value).toBe("Hello\nthere");
    expect(screen.getByText("Characters: 10")).toBeTruthy();
    expect(timeInput("Start").value).toBe(formatAssTimeMs(1000));
    expect(timeInput("End").value).toBe(formatAssTimeMs(3000));
  });

  it("shifts End along when Start is typed past it, keeping the length", () => {
    const { onChange } = renderPanel();

    fireEvent.change(timeInput("Start"), { target: { value: "0:00:09.00" } });
    fireEvent.keyDown(timeInput("Start"), { key: "Enter" });
    expect(onChange).toHaveBeenLastCalledWith({ start: 9000, end: 11000 });
  });

  it("shifts Start along when End is typed before it, clamped at zero", () => {
    const { onChange } = renderPanel();

    fireEvent.change(timeInput("End"), { target: { value: "0:00:00.10" } });
    fireEvent.blur(timeInput("End"));

    expect(onChange).toHaveBeenLastCalledWith({ start: 0, end: 100 });
  });

  it("reports an invalid time instead of committing it", () => {
    const { onChange } = renderPanel();

    fireEvent.change(timeInput("Start"), { target: { value: "later" } });
    fireEvent.blur(timeInput("Start"));

    expect(screen.getByText("Use H:MM:SS.cc")).toBeTruthy();
    expect(onChange).not.toHaveBeenCalled();
    expect(timeInput("Start").value).toBe(formatAssTimeMs(1000));
  });

  it("groups typing in one editing session into a single text change", () => {
    const { onChange } = renderPanel();

    fireEvent.change(textarea(), { target: { value: "Hi\nthere" } });

    expect(onChange).toHaveBeenLastCalledWith(
      { text: "Hi\\Nthere" },
      "text:a:0",
    );
  });

  it("preserves soft breaks and raw override tags while editing", () => {
    getDefaultStore().set(showLineBreakTagsAtom, false);
    const { onChange } = renderPanel({
      item: makeItem({
        text: "{\\fnFont\\Name\\t(0,500,\\fs40)}first\\nsecond\\Nthird",
      }),
    });

    expect(textarea().value).toBe(
      "{\\fnFont\\Name\\t(0,500,\\fs40)}first\\nsecond\nthird",
    );
    fireEvent.change(textarea(), {
      target: {
        value: "{\\fnFont\\Name\\t(0,500,\\fs40)}first\\nsecond\nthird!",
      },
    });
    expect(onChange).toHaveBeenLastCalledWith(
      { text: "{\\fnFont\\Name\\t(0,500,\\fs40)}first\\nsecond\\Nthird!" },
      "text:a:0",
    );
  });

  it("inserts a soft break over the selection on Shift+Enter", () => {
    const { onChange, onInsertFollowing } = renderPanel({
      item: makeItem({ text: "hello world" }),
    });
    textarea().setSelectionRange(5, 6);
    fireEvent.keyDown(textarea(), { key: "Enter", shiftKey: true });
    expect(onChange).toHaveBeenLastCalledWith(
      { text: "hello\\Nworld" },
      "text:a:0",
    );
    expect(onInsertFollowing).not.toHaveBeenCalled();
  });

  it("inserts the chosen soft break tag on Shift+Enter", () => {
    getDefaultStore().set(softBreakTagAtom, "\\n");
    const { onChange } = renderPanel({ item: makeItem({ text: "hello" }) });
    textarea().setSelectionRange(5, 5);
    fireEvent.keyDown(textarea(), { key: "Enter", shiftKey: true });
    expect(onChange).toHaveBeenLastCalledWith({ text: "hello\\n" }, "text:a:0");
  });

  it("inserts a following subtitle on Enter instead of a line break", () => {
    const { onChange, onInsertFollowing } = renderPanel({
      item: makeItem({ text: "hello" }),
    });
    fireEvent.keyDown(textarea(), { key: "Enter" });
    expect(onInsertFollowing).toHaveBeenCalledOnce();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("shows \\N as a new line when the line break tags setting is off", () => {
    getDefaultStore().set(showLineBreakTagsAtom, false);
    renderPanel({ item: makeItem({ text: "hello\\Nworld" }) });
    expect(textarea().value).toBe("hello\nworld");
  });

  it("shows \\N as text by default", () => {
    renderPanel({ item: makeItem({ text: "hello\\Nworld" }) });
    expect(textarea().value).toBe("hello\\Nworld");
  });

  it("warns only when the longest visible line exceeds the configured threshold", () => {
    getDefaultStore().set(lineLengthWarningAtom, 4);
    renderPanel({ item: makeItem({ text: "{\\b1}hello\\Nyes" }) });
    expect(screen.getByRole("status").textContent).toContain("4 characters");
  });

  it("suggests override tags as a list that Tab or Enter accepts", () => {
    getDefaultStore().set(tagHelpAtom, true);
    const { onChange, onInsertFollowing } = renderPanel({
      item: makeItem({ text: "{\\p}" }),
    });
    const field = textarea();
    field.focus();
    field.setSelectionRange(3, 3);
    fireEvent.select(field);
    const options = screen.getAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual([
      expect.stringContaining("\\pos"),
      expect.stringContaining("\\pbo"),
    ]);
    fireEvent.keyDown(field, { key: "ArrowDown" });
    fireEvent.keyDown(field, { key: "Tab" });
    expect(onChange).toHaveBeenLastCalledWith(
      { text: "{\\pbo}" },
      expect.any(String),
    );
    expect(onInsertFollowing).not.toHaveBeenCalled();
  });

  it("highlights a suggestion on hover", () => {
    getDefaultStore().set(tagHelpAtom, true);
    renderPanel({ item: makeItem({ text: "{\\p}" }) });
    const field = textarea();
    field.focus();
    field.setSelectionRange(3, 3);
    fireEvent.select(field);
    const [, second] = screen.getAllByRole("option");
    fireEvent.mouseEnter(second);
    expect(second.getAttribute("aria-selected")).toBe("true");
  });

  it("inserts a line break escape when a backslash is typed in subtitle text", () => {
    getDefaultStore().set(tagHelpAtom, true);
    const { onChange } = renderPanel({ item: makeItem({ text: "hello\\" }) });
    const field = textarea();
    field.focus();
    field.setSelectionRange(6, 6);
    fireEvent.select(field);
    fireEvent.keyDown(field, { key: "Enter" });
    expect(onChange).toHaveBeenLastCalledWith(
      { text: "hello\\N" },
      expect.any(String),
    );
  });

  it("closes the tag suggestions on Escape so Enter inserts a following subtitle", () => {
    getDefaultStore().set(tagHelpAtom, true);
    const { onChange, onInsertFollowing } = renderPanel({
      item: makeItem({ text: "{\\p}" }),
    });
    const field = textarea();
    field.focus();
    field.setSelectionRange(3, 3);
    fireEvent.select(field);
    fireEvent.keyDown(field, { key: "Escape" });
    expect(screen.queryByRole("listbox")).toBeNull();
    fireEvent.keyDown(field, { key: "Enter" });
    expect(onInsertFollowing).toHaveBeenCalledOnce();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("shows contextual help and keeps find highlights alongside tag highlighting", () => {
    getDefaultStore().set(tagHelpAtom, true);
    getDefaultStore().set(tagHighlightAtom, true);
    getDefaultStore().set(findHighlightAtom, {
      query: "fs",
      matchCase: false,
      useRegex: false,
    });
    const text = "{\\fs40}hello";
    const { onChange } = renderPanel({ item: makeItem({ text }) });
    const field = textarea();
    field.focus();
    field.setSelectionRange(6, 6);
    fireEvent.select(field);
    expect(screen.getByRole("status").textContent).toContain("Font size");
    const marked = document.querySelector(".find-match .ass-tag");
    expect(marked?.textContent).toBe("fs");
    fireEvent.change(field, { target: { value: "{\\fs40}hello!" } });
    expect(onChange).toHaveBeenCalledWith(
      { text: "{\\fs40}hello!" },
      expect.any(String),
    );
  });

  it("wraps the selected text with a bold override tag", () => {
    const { onChange } = renderPanel();
    const field = textarea();

    field.focus();
    field.setSelectionRange(0, 5);
    fireEvent.click(screen.getByRole("button", { name: "Bold" }));

    expect(onChange).toHaveBeenLastCalledWith(
      { text: "{\\b1}Hello{\\b0}\\Nthere" },
      "text:a:2",
    );
  });

  it("turns on native spell check in the text box when the spell checker is enabled", () => {
    const store = getDefaultStore();
    store.set(spellCheckAtom, true);
    renderPanel();
    expect(textarea().getAttribute("spellcheck")).toBe("true");
    store.set(spellCheckAtom, false);
  });

  it("reports a style chosen from the style select", async () => {
    const { onStyleChange } = renderPanel();

    // The Select's hidden input and visible input both show "Default"; the visible one comes first.
    fireEvent.click(screen.getAllByDisplayValue("Default")[0]);
    fireEvent.click(await screen.findByRole("option", { name: "Sans" }));

    expect(onStyleChange).toHaveBeenCalledWith("Sans");
  });

  it("hides the layer, actor, effect and margin fields when turned off", () => {
    getDefaultStore().set(showLineFieldsAtom, false);
    renderPanel();

    expect(screen.queryByLabelText("Layer")).toBeNull();
    expect(screen.queryByLabelText("Vert")).toBeNull();
    getDefaultStore().set(showLineFieldsAtom, true);
  });

  it("applies actor, effect and margin edits to the selection", () => {
    const { onSelectionChange } = renderPanel();

    fireEvent.change(screen.getByRole("combobox", { name: "Actor" }), {
      target: { value: "Bob" },
    });
    fireEvent.change(screen.getByLabelText("Effect"), {
      target: { value: "Banner;10" },
    });
    fireEvent.change(screen.getByLabelText("Vert"), {
      target: { value: "40" },
    });

    expect(onSelectionChange).toHaveBeenCalledWith({ name: "Bob" }, "name:a");
    expect(onSelectionChange).toHaveBeenCalledWith(
      { effect: "Banner;10" },
      "effect:a",
    );
    expect(onSelectionChange).toHaveBeenCalledWith(
      { marginV: 40 },
      "marginV:a",
    );
  });
});
