import { MantineProvider } from "@mantine/core";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createStore, Provider } from "jotai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { theme } from "@/config/theme";
import { FontCollectorDialog } from "@/modules/styles/components/FontCollectorDialog";
import { createEmptyScript } from "@/modules/ass/utils/ass";
import { pickFile } from "@/modules/ass/utils/pickFile";
import { scriptAtom } from "@/modules/ass/state/script";
import { listEmbeddedFonts } from "@/modules/styles/utils/embeddedFonts";
import { createStyle } from "@/modules/styles/utils/styles";
import { notify } from "@/helpers/notify";
import { dialogAtom } from "@/state/ui";
import { isDesktopApp } from "@/modules/app/utils/quit";
import {
  scanSystemFonts,
  readSystemFont,
} from "@/modules/styles/utils/systemFonts";
import { fontFixture } from "../utils/fontFixture";

vi.mock("@/helpers/notify", () => ({ notify: vi.fn() }));
vi.mock("@/modules/ass/utils/pickFile", () => ({ pickFile: vi.fn() }));
vi.mock("@/modules/app/utils/quit", () => ({
  isDesktopApp: vi.fn(() => false),
}));
vi.mock("@/modules/styles/utils/systemFonts", () => ({
  scanSystemFonts: vi.fn(),
  readSystemFont: vi.fn(),
}));

const renderDialog = () => {
  const store = createStore();
  store.set(scriptAtom, {
    ...createEmptyScript(),
    styles: [{ ...createStyle("Default"), Fontname: "Arial" }],
    events: [],
  });
  store.set(dialogAtom, "fontCollector");
  render(
    <Provider store={store}>
      <MantineProvider theme={theme} env="test">
        <FontCollectorDialog />
      </MantineProvider>
    </Provider>,
  );
  return store;
};

const fontRow = () =>
  screen.getByText("Arial").closest("tr") as HTMLTableRowElement;

const fontFile = (name: string, family = "Arial") => {
  const file = new File(["font"], name);
  // jsdom's File has no arrayBuffer().
  file.arrayBuffer = async () => fontFixture(family).buffer;
  return file;
};

const clickEmbed = () =>
  userEvent.click(
    within(fontRow()).getByRole("button", { name: "Embed file" }),
  );

describe("FontCollectorDialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(isDesktopApp).mockReturnValue(false);
  });

  it("embeds a picked font file and removes it again", async () => {
    vi.mocked(pickFile).mockResolvedValue(fontFile("arial-regular.TTF"));
    const store = renderDialog();
    expect(fontRow().textContent).toContain("Not embedded");

    await clickEmbed();

    await waitFor(() =>
      expect(listEmbeddedFonts(store.get(scriptAtom))).toEqual([
        { fileName: "arial-regular.TTF", names: ["Arial"] },
      ]),
    );
    expect(screen.getByRole("button", { name: "Add file" })).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: "Remove" }));

    expect(listEmbeddedFonts(store.get(scriptAtom))).toEqual([]);
    expect(fontRow().textContent).toContain("Not embedded");
  });

  it("rejects a file that is not a font", async () => {
    vi.mocked(pickFile).mockResolvedValue(fontFile("notes.txt"));
    const store = renderDialog();

    await clickEmbed();

    expect(notify).toHaveBeenCalledWith(
      expect.stringContaining("Choose a .ttf"),
    );
    expect(listEmbeddedFonts(store.get(scriptAtom))).toEqual([]);
  });

  it("does nothing when the file picker is cancelled", async () => {
    vi.mocked(pickFile).mockResolvedValue(null);
    const store = renderDialog();

    await clickEmbed();

    expect(notify).not.toHaveBeenCalled();
    expect(listEmbeddedFonts(store.get(scriptAtom))).toEqual([]);
  });

  it("clears loading and enables Close when the real file picker emits cancel", async () => {
    const actual = await vi.importActual<
      typeof import("@/modules/ass/utils/pickFile")
    >("@/modules/ass/utils/pickFile");
    vi.mocked(pickFile).mockImplementationOnce(actual.pickFile);
    const click = vi
      .spyOn(HTMLInputElement.prototype, "click")
      .mockImplementation(() => {});
    const store = renderDialog();
    try {
      await clickEmbed();
      expect(screen.getByRole("button", { name: "Close" })).toHaveProperty(
        "disabled",
        true,
      );
      const input = click.mock.contexts[0];
      if (!(input instanceof HTMLInputElement))
        throw new Error("File picker was not opened.");
      fireEvent(input, new Event("cancel"));
      await waitFor(() =>
        expect(screen.getByRole("button", { name: "Close" })).toHaveProperty(
          "disabled",
          false,
        ),
      );
      expect(screen.getByRole("button", { name: "Embed file" })).toHaveProperty(
        "disabled",
        false,
      );
      expect(listEmbeddedFonts(store.get(scriptAtom))).toEqual([]);
      expect(notify).not.toHaveBeenCalled();
      await userEvent.click(screen.getByRole("button", { name: "Close" }));
      expect(store.get(dialogAtom)).toBeNull();
    } finally {
      click.mockRestore();
    }
  });

  it("closes the dialog with Close", async () => {
    const store = renderDialog();

    await userEvent.click(screen.getByRole("button", { name: "Close" }));

    expect(store.get(dialogAtom)).toBeNull();
  });

  it("rejects a file with a misleading name and a different family", async () => {
    vi.mocked(pickFile).mockResolvedValue(fontFile("Arial.ttf", "Verdana"));
    const store = renderDialog();
    await clickEmbed();
    expect(notify).toHaveBeenCalledWith(expect.stringContaining("not Arial"));
    expect(listEmbeddedFonts(store.get(scriptAtom))).toEqual([]);
  });

  it("scans on desktop and collects every matching face", async () => {
    vi.mocked(isDesktopApp).mockReturnValue(true);
    vi.mocked(scanSystemFonts).mockResolvedValue([
      { id: 0, fileName: "regular.ttf", families: ["Arial"] },
      { id: 1, fileName: "bold.ttf", families: ["Arial"] },
      { id: 2, fileName: "other.ttf", families: ["Verdana"] },
    ]);
    vi.mocked(readSystemFont).mockResolvedValue(fontFixture());
    const store = renderDialog();
    await userEvent.click(
      screen.getByRole("button", { name: "Scan installed fonts" }),
    );
    await userEvent.click(
      await screen.findByRole("button", { name: "Collect installed (2)" }),
    );
    await waitFor(() =>
      expect(listEmbeddedFonts(store.get(scriptAtom))).toHaveLength(2),
    );
    expect(readSystemFont).toHaveBeenCalledTimes(2);
  });

  it("reports scanner failure", async () => {
    vi.mocked(isDesktopApp).mockReturnValue(true);
    vi.mocked(scanSystemFonts).mockRejectedValue(new Error("Access denied"));
    renderDialog();
    await userEvent.click(
      screen.getByRole("button", { name: "Scan installed fonts" }),
    );
    expect(notify).toHaveBeenCalledWith(
      expect.stringContaining("Access denied"),
    );
  });

  it("leaves the script unchanged if reading any installed face fails", async () => {
    vi.mocked(isDesktopApp).mockReturnValue(true);
    vi.mocked(scanSystemFonts).mockResolvedValue([
      { id: 0, fileName: "regular.ttf", families: ["Arial"] },
      { id: 1, fileName: "bold.ttf", families: ["Arial"] },
    ]);
    vi.mocked(readSystemFont)
      .mockResolvedValueOnce(fontFixture())
      .mockRejectedValueOnce(new Error("Could not read font"));
    const store = renderDialog();
    await userEvent.click(
      screen.getByRole("button", { name: "Scan installed fonts" }),
    );
    await userEvent.click(
      await screen.findByRole("button", { name: "Collect installed (2)" }),
    );
    expect(notify).toHaveBeenCalledWith(
      expect.stringContaining("Could not read font"),
    );
    expect(listEmbeddedFonts(store.get(scriptAtom))).toEqual([]);
  });
});
