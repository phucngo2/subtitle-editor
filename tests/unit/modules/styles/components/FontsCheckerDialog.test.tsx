import { MantineProvider } from "@mantine/core";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createStore, Provider } from "jotai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { theme } from "@/config/theme";
import { FontsCheckerDialog } from "@/modules/styles/components/FontsCheckerDialog";
import { createEmptyScript, createSubtitleItem } from "@/modules/ass/utils/ass";
import { scriptAtom } from "@/modules/ass/state/script";
import { dialogAtom, revealAtom, selectedIdsAtom } from "@/state/ui";
import { createStyle } from "@/modules/styles/utils/styles";

const { isInstalled } = vi.hoisted(() => ({
  isInstalled: vi.fn<(name: string) => boolean | null>(),
}));

vi.mock("@/modules/styles/utils/fonts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/styles/utils/fonts")>()),
  createFontDetector: () => isInstalled,
}));

const seedStore = (events = defaultEvents(), styles = defaultStyles()) => {
  const store = createStore();
  store.set(scriptAtom, {
    ...createEmptyScript(),
    styles,
    events,
  });
  store.set(dialogAtom, "fontsCheck");
  return store;
};

const defaultStyles = () => [
  { ...createStyle("Default"), Fontname: "Arial" },
  { ...createStyle("Sign"), Fontname: "Missing Sign" },
  { ...createStyle("Unused"), Fontname: "Ghost" },
];

const defaultEvents = () => [
  createSubtitleItem({
    id: "a",
    start: 0,
    end: 1000,
    style: "Default",
    text: "One",
  }),
  createSubtitleItem({
    id: "b",
    start: 1000,
    end: 2000,
    style: "Sign",
    text: "Two",
  }),
  createSubtitleItem({
    id: "c",
    start: 2000,
    end: 3000,
    style: "Default",
    text: "{\\fnInline Font}Three",
  }),
];

const renderDialog = (store = seedStore()) =>
  render(
    <Provider store={store}>
      <MantineProvider theme={theme} env="test">
        <FontsCheckerDialog />
      </MantineProvider>
    </Provider>,
  );

const fontRow = (name: string) =>
  screen.getByText(name).closest("tr") as HTMLTableRowElement;

describe("FontsCheckerDialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    isInstalled.mockImplementation((name) => {
      if (name === "Arial") return true;
      if (name === "Inline Font") return null;
      return false;
    });
  });

  it("lists each font with its status, users and line count", () => {
    renderDialog();

    expect(screen.getByText("4 font(s) used, 2 missing.")).toBeTruthy();
    expect(fontRow("Arial").textContent).toContain("Installed");
    expect(fontRow("Arial").textContent).toContain("Default · 2 line(s)");
    expect(fontRow("Missing Sign").textContent).toContain("Missing");
    expect(fontRow("Inline Font").textContent).toContain("Unknown");
    expect(fontRow("Inline Font").textContent).toContain(
      "Inline \\fn · 1 line(s)",
    );
  });

  it("marks bundled fonts as bundled without asking the detector", () => {
    const store = seedStore(
      [],
      [{ ...createStyle("Body"), Fontname: "inter" }],
    );
    renderDialog(store);

    expect(fontRow("inter").textContent).toContain("Bundled");
    expect(screen.getByText("1 font(s) used, none missing.")).toBeTruthy();
  });

  it("explains when the script uses no fonts", () => {
    renderDialog(seedStore([], []));

    expect(screen.getByText("This script uses no fonts.")).toBeTruthy();
  });

  it("selects the lines that use a font and closes", async () => {
    const store = seedStore();
    renderDialog(store);

    await userEvent.click(
      within(fontRow("Missing Sign")).getByRole("button", {
        name: "Select lines",
      }),
    );

    expect(store.get(selectedIdsAtom)).toEqual(["b"]);
    expect(store.get(revealAtom)).toEqual({ id: "b" });
    expect(store.get(dialogAtom)).toBeNull();
  });

  it("disables Select lines for a font no line uses", () => {
    renderDialog();

    expect(
      (
        within(fontRow("Ghost")).getByRole("button", {
          name: "Select lines",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
  });

  it("closes the dialog with Close", async () => {
    const store = seedStore();
    renderDialog(store);

    await userEvent.click(screen.getByRole("button", { name: "Close" }));

    expect(store.get(dialogAtom)).toBeNull();
  });
});
