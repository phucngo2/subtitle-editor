import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createStore, Provider } from "jotai";
import { describe, expect, it } from "vitest";
import { theme } from "@/config/theme";
import { TagEditorDialog } from "@/modules/tools/components/TagEditorDialog";
import { createEmptyScript, createSubtitleItem } from "@/modules/ass/utils/ass";
import { scriptAtom } from "@/modules/ass/state/script";
import { dialogAtom, selectedIdsAtom } from "@/state/ui";

const seedStore = (selectedIds: string[] = []) => {
  const store = createStore();
  store.set(scriptAtom, {
    ...createEmptyScript(),
    events: [
      createSubtitleItem({
        id: "a",
        start: 0,
        end: 1000,
        text: "{\\b1\\i1}One",
      }),
      createSubtitleItem({ id: "b", start: 1000, end: 2000, text: "Two" }),
      createSubtitleItem({
        id: "c",
        start: 2000,
        end: 3000,
        text: "{\\b1}Three",
      }),
    ],
  });
  store.set(selectedIdsAtom, selectedIds);
  store.set(dialogAtom, "tags");
  return store;
};

const renderDialog = (store: ReturnType<typeof createStore>) =>
  render(
    <Provider store={store}>
      <MantineProvider theme={theme}>
        <TagEditorDialog />
      </MantineProvider>
    </Provider>,
  );

const textOf = (store: ReturnType<typeof createStore>, id: string) =>
  store.get(scriptAtom).events.find((event) => event.id === id)?.text;

describe("TagEditorDialog", () => {
  it("asks for a selection and disables the presets when nothing is selected", () => {
    renderDialog(seedStore());

    expect(
      screen.getByText("Select subtitles to see their tags."),
    ).toBeTruthy();
    expect(
      (screen.getByRole("button", { name: "Bold" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    expect(
      (screen.getByRole("button", { name: "Add" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });

  it("lists the tags in use with how many selected lines use each", () => {
    renderDialog(seedStore(["a", "b", "c"]));

    expect(
      screen.getByRole("button", { name: "Remove all b tags" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Remove all i tags" }),
    ).toBeTruthy();
    expect(screen.getByText("2 line(s)", { exact: false })).toBeTruthy();
    expect(screen.getByText("1 line(s)", { exact: false })).toBeTruthy();
  });

  it("reports when the selected lines have no override tags", () => {
    renderDialog(seedStore(["b"]));

    expect(
      screen.getByText("No override tags in the selected subtitles."),
    ).toBeTruthy();
  });

  it("adds a preset tag to every selected subtitle", async () => {
    const store = seedStore(["a", "b"]);
    renderDialog(store);

    await userEvent.click(screen.getByRole("button", { name: "Italic" }));

    // An existing tag of the same name is moved, not duplicated.
    expect(textOf(store, "a")).toBe("{\\i1\\b1}One");
    expect(textOf(store, "b")).toContain("\\i1");
    expect(textOf(store, "c")).toBe("{\\b1}Three");
  });

  it("adds a typed tag with Add and clears the input", async () => {
    const store = seedStore(["b"]);
    renderDialog(store);

    const input = screen.getByRole("textbox", { name: "Override tag" });
    await userEvent.type(input, "\\pos(10,20)");
    await userEvent.click(screen.getByRole("button", { name: "Add" }));

    expect(textOf(store, "b")).toContain("\\pos(10,20)");
    expect((input as HTMLInputElement).value).toBe("");
  });

  it("requires tags to start with a backslash", async () => {
    const store = seedStore(["b"]);
    renderDialog(store);

    await userEvent.type(
      screen.getByRole("textbox", { name: "Override tag" }),
      "pos(10,20)",
    );

    expect(
      (screen.getByRole("button", { name: "Add" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    await userEvent.keyboard("{Enter}");
    expect(textOf(store, "b")).toBe("Two");
  });

  it("adds a typed tag when Enter is pressed", async () => {
    const store = seedStore(["b"]);
    renderDialog(store);

    await userEvent.type(
      screen.getByRole("textbox", { name: "Override tag" }),
      "\\fs40{Enter}",
    );

    expect(textOf(store, "b")).toContain("\\fs40");
  });

  it("removes every instance of a tag from the selection", async () => {
    const store = seedStore(["a", "c"]);
    renderDialog(store);

    await userEvent.click(
      screen.getByRole("button", { name: "Remove all b tags" }),
    );

    expect(textOf(store, "a")).toBe("{\\i1}One");
    expect(textOf(store, "c")).toBe("Three");
  });

  it("closes the dialog from Done", async () => {
    const store = seedStore();
    renderDialog(store);

    await userEvent.click(screen.getByRole("button", { name: "Done" }));

    expect(store.get(dialogAtom)).toBeNull();
  });
});
