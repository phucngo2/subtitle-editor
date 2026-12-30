import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createStore, Provider } from "jotai";
import { beforeEach, describe, expect, it } from "vitest";
import { theme } from "@/config/theme";
import { GoToDialog } from "@/modules/tools/components/GoToDialog";
import { createEmptyScript, createSubtitleItem } from "@/modules/ass/utils/ass";
import { scriptAtom } from "@/modules/ass/state/script";
import { setPlayheadMs } from "@/modules/timeline/state/playhead";
import { dialogAtom, selectedIdsAtom } from "@/state/ui";

const seedStore = (texts: string[] = ["One", "Two"]) => {
  const store = createStore();
  store.set(scriptAtom, {
    ...createEmptyScript(),
    events: texts.map((text, index) =>
      createSubtitleItem({
        id: `line-${index + 1}`,
        start: index * 1000,
        end: index * 1000 + 500,
        text,
      }),
    ),
  });
  store.set(selectedIdsAtom, ["line-1"]);
  store.set(dialogAtom, "goTo");
  return store;
};

const renderDialog = (store: ReturnType<typeof createStore>) =>
  render(
    <Provider store={store}>
      <MantineProvider theme={theme}>
        <GoToDialog />
      </MantineProvider>
    </Provider>,
  );

describe("GoToDialog submit guards", () => {
  beforeEach(() => {
    setPlayheadMs(0);
  });

  it("does nothing when Enter is pressed for a line that does not exist", async () => {
    const store = seedStore();
    renderDialog(store);

    await userEvent.type(
      screen.getByRole("textbox", { name: "Line number" }),
      "9{Enter}",
    );

    expect(store.get(dialogAtom)).toBe("goTo");
    expect(store.get(selectedIdsAtom)).toEqual(["line-1"]);
  });

  it("does nothing when Enter is pressed with an unreadable time", async () => {
    const store = seedStore();
    renderDialog(store);

    await userEvent.click(screen.getByRole("radio", { name: "Time" }));
    await userEvent.type(
      screen.getByRole("textbox", { name: "Time" }),
      "abc{Enter}",
    );

    expect(store.get(dialogAtom)).toBe("goTo");
    expect(store.get(selectedIdsAtom)).toEqual(["line-1"]);
  });

  it("previews a line with no text as (empty)", async () => {
    renderDialog(seedStore(["", "Two"]));

    await userEvent.type(
      screen.getByRole("textbox", { name: "Line number" }),
      "1",
    );

    expect(screen.getByText(/\(empty\)/)).toBeTruthy();
  });
});
