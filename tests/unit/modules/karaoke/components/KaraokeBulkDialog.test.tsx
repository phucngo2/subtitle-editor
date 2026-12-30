import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createStore, Provider } from "jotai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { theme } from "@/config/theme";
import { KaraokeBulkDialog } from "@/modules/karaoke/components/KaraokeBulkDialog";
import { createEmptyScript, createSubtitleItem } from "@/modules/ass/utils/ass";
import { scriptAtom } from "@/modules/ass/state/script";
import { dialogAtom, selectedIdsAtom } from "@/state/ui";
import { notify } from "@/helpers/notify";

vi.mock("@/helpers/notify", () => ({ notify: vi.fn() }));

const seedStore = (events = defaultEvents(), selectedIds: string[] = []) => {
  const store = createStore();
  store.set(scriptAtom, { ...createEmptyScript(), events });
  store.set(selectedIdsAtom, selectedIds);
  store.set(dialogAtom, "karaokeBulk");
  return store;
};

const defaultEvents = () => [
  createSubtitleItem({
    id: "a",
    start: 1000,
    end: 3000,
    text: "Hello world",
  }),
  createSubtitleItem({
    id: "b",
    start: 3000,
    end: 5000,
    text: "{\\k20}Ka{\\k30}ra",
  }),
  createSubtitleItem({
    id: "c",
    start: 5000,
    end: 6000,
    text: "Note",
    comment: true,
  }),
];

const renderDialog = (store: ReturnType<typeof createStore>) =>
  render(
    <Provider store={store}>
      <MantineProvider theme={theme}>
        <KaraokeBulkDialog />
      </MantineProvider>
    </Provider>,
  );

const applyButton = () =>
  screen.getByRole("button", { name: "Apply" }) as HTMLButtonElement;

describe("KaraokeBulkDialog", () => {
  beforeEach(() => {
    vi.mocked(notify).mockClear();
  });

  it("splits every non-comment line into karaoke syllables and reports it", async () => {
    const store = seedStore();
    renderDialog(store);

    expect(
      screen.getByText("2 line(s) will change. Comment lines are skipped."),
    ).toBeTruthy();
    await userEvent.click(applyButton());

    const [first, second, comment] = store.get(scriptAtom).events;
    expect(first.text).toContain("\\k");
    expect(second.text).not.toBe("{\\k20}Ka{\\k30}ra");
    expect(comment.text).toBe("Note");
    expect(notify).toHaveBeenCalledWith("Split 2 line(s) into syllables.");
    expect(store.get(dialogAtom)).toBeNull();
  });

  it("removes karaoke tags in remove mode", async () => {
    const store = seedStore();
    renderDialog(store);

    await userEvent.click(screen.getByRole("radio", { name: "Remove" }));
    expect(
      screen.getByText("1 line(s) will change. Comment lines are skipped."),
    ).toBeTruthy();
    await userEvent.click(applyButton());

    expect(store.get(scriptAtom).events[1].text).toBe("Kara");
    expect(notify).toHaveBeenCalledWith("Removed karaoke from 1 line(s).");
  });

  it("only changes the lines in scope", async () => {
    const store = seedStore(defaultEvents(), ["a"]);
    renderDialog(store);

    expect(
      screen.getByText("1 line(s) will change. Comment lines are skipped."),
    ).toBeTruthy();
    await userEvent.click(applyButton());

    expect(store.get(scriptAtom).events[1].text).toBe("{\\k20}Ka{\\k30}ra");
  });

  it("disables Apply when no line would change", async () => {
    const store = seedStore([
      createSubtitleItem({ id: "a", start: 1000, end: 2000, text: "Kara" }),
    ]);
    renderDialog(store);

    await userEvent.click(screen.getByRole("radio", { name: "Remove" }));

    expect(applyButton().disabled).toBe(true);
  });
});
