import { MantineProvider } from "@mantine/core";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { createStore, Provider } from "jotai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { theme } from "@/config/theme";
import { FontCollectorDialog } from "@/modules/styles/components/FontCollectorDialog";
import { createEmptyScript } from "@/modules/ass/utils/ass";
import { pickFiles } from "@/modules/ass/utils/pickFile";
import { assFileAtom } from "@/modules/ass/state/assFile";
import { scriptAtom } from "@/modules/ass/state/script";
import { listEmbeddedFonts } from "@/modules/styles/utils/embeddedFonts";
import { createStyle } from "@/modules/styles/utils/styles";
import {
  browseFolder,
  downloadZip,
  linkSystemFont,
  writeCollectedFile,
} from "@/modules/styles/utils/collectorOutput";
import { notify } from "@/helpers/notify";
import { dialogAtom } from "@/state/ui";
import { isDesktopApp } from "@/modules/app/utils/quit";
import {
  scanSystemFonts,
  readSystemFont,
} from "@/modules/styles/utils/systemFonts";
import { fontFixture } from "../utils/fontFixture";

vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(),
  isTauri: vi.fn(() => false),
}));
vi.mock("@/helpers/notify", () => ({ notify: vi.fn() }));
vi.mock("@/modules/ass/utils/pickFile", () => ({ pickFiles: vi.fn() }));
vi.mock("@/modules/app/utils/quit", () => ({ isDesktopApp: vi.fn() }));
vi.mock("@/modules/styles/utils/systemFonts", () => ({
  scanSystemFonts: vi.fn(),
  readSystemFont: vi.fn(),
}));
vi.mock("@/modules/styles/utils/collectorOutput", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  browseFolder: vi.fn(),
  downloadZip: vi.fn(),
  linkSystemFont: vi.fn(),
  writeCollectedFile: vi.fn(),
}));

const renderDialog = (saved?: string) => {
  const store = createStore();
  store.set(scriptAtom, {
    ...createEmptyScript(),
    styles: [{ ...createStyle("Default"), Fontname: "Arial" }],
    events: [
      {
        id: "1",
        layer: 0,
        start: 0,
        end: 1000,
        style: "Default",
        name: "",
        marginL: 0,
        marginR: 0,
        marginV: 0,
        effect: "",
        text: "Hi",
        comment: false,
      },
    ],
  });
  if (saved) store.set(assFileAtom, { kind: "path", path: saved });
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

const fontFile = (name: string) => {
  const file = new File(["font"], name);
  // jsdom's File has no arrayBuffer().
  file.arrayBuffer = async () => fontFixture().buffer;
  return file;
};

const click = (name: string | RegExp, role = "button") =>
  userEvent.click(screen.getByRole(role, { name }));
const choose = (name: string) => click(name, "radio");
const log = () => screen.getByRole("log").textContent;
const start = async (expected: string) => {
  await click("Start!");
  await waitFor(() => expect(log()).toContain(expected));
};

const useInstalledArial = () => {
  vi.mocked(isDesktopApp).mockReturnValue(true);
  vi.mocked(scanSystemFonts).mockResolvedValue([
    { id: 4, fileName: "arial.ttf", families: ["Arial"] },
  ]);
  vi.mocked(readSystemFont).mockResolvedValue(fontFixture());
};

const destination = () =>
  screen.getByRole("textbox") as HTMLInputElement & { value: string };

describe("FontCollectorDialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.mocked(isTauri).mockReturnValue(false);
    vi.mocked(isDesktopApp).mockReturnValue(false);
  });

  it("checks fonts with added files and hides folder actions on the web", async () => {
    vi.mocked(pickFiles).mockResolvedValue([
      fontFile("arial.ttf"),
      new File(["x"], "notes.txt"),
    ]);
    renderDialog();
    expect(screen.queryByRole("radio", { name: /to folder/ })).toBeNull();
    expect(destination().disabled).toBe(true);
    await start("Could not find font 'Arial'");

    await click("Add font files");
    expect(notify).toHaveBeenCalledWith(expect.stringContaining("Choose a"));
    await start("All fonts found.");
    expect(log()).toContain("Found 'Arial' at 'arial.ttf'");
    expect(scanSystemFonts).not.toHaveBeenCalled();

    await click("Remove added arial.ttf");
    await start("Could not find font 'Arial'");
  });

  it("downloads a zip, or reports that it was cancelled", async () => {
    vi.mocked(pickFiles).mockResolvedValue([fontFile("arial.ttf")]);
    vi.mocked(downloadZip)
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false);
    renderDialog();
    await click("Add font files");
    await choose("Copy fonts to zipped archive");
    await start("Done. All fonts copied.");
    await start("Cancelled. No archive was saved.");
  });

  it("embeds the found fonts and removes them again", async () => {
    vi.mocked(pickFiles).mockResolvedValue([fontFile("arial.ttf")]);
    const store = renderDialog();
    await click("Add font files");
    await choose("Embed fonts in the subtitle file");
    await start("Done. All fonts embedded.");
    expect(listEmbeddedFonts(store.get(scriptAtom))).toHaveLength(1);

    await click("Remove added arial.ttf");
    await choose("Check fonts for availability");
    await start("at 'arial.ttf (embedded in the script)'");

    await choose("Embed fonts in the subtitle file");
    await click("Remove embedded arial.ttf");
    expect(listEmbeddedFonts(store.get(scriptAtom))).toEqual([]);
  });

  it("copies installed fonts to the chosen folder or zip on desktop", async () => {
    useInstalledArial();
    vi.mocked(writeCollectedFile).mockResolvedValue("copied");
    vi.mocked(browseFolder).mockResolvedValue("/out");
    renderDialog();

    await choose("Copy fonts to folder");
    await start("Invalid destination.");
    await click("Browse…");
    await start("Done. All fonts copied.");
    expect(writeCollectedFile).toHaveBeenLastCalledWith(
      "/out/arial.ttf",
      expect.any(Uint8Array),
    );

    await choose("Copy fonts to zipped archive");
    expect(destination().value).toBe("/out/fonts.zip");
    await start("Done. All fonts copied.");
    expect(writeCollectedFile).toHaveBeenLastCalledWith(
      "/out/fonts.zip",
      expect.any(Uint8Array),
    );

    await choose("Copy fonts to folder");
    expect(destination().value).toBe("/out");
  });

  it("copies next to a saved script and symlinks", async () => {
    useInstalledArial();
    vi.mocked(writeCollectedFile).mockResolvedValue("exists");
    vi.mocked(linkSystemFont).mockResolvedValue("symlinked");
    renderDialog("/videos/show.ass");

    await choose("Copy fonts to subtitle file's folder");
    await start("arial.ttf already exists on destination.");
    expect(writeCollectedFile).toHaveBeenCalledWith(
      "/videos/arial.ttf",
      expect.any(Uint8Array),
    );

    await choose("Symlink fonts to folder");
    await userEvent.type(destination(), "/links");
    await start("* Symlinked arial.ttf.");
    expect(linkSystemFont).toHaveBeenCalledWith(4, "/links");
  });

  it("disables the script folder action until the script is saved", () => {
    useInstalledArial();
    renderDialog();
    expect(
      screen.getByRole("radio", { name: /subtitle file's folder/ }),
    ).toHaveProperty("disabled", true);
  });

  it("reports scan and write failures", async () => {
    useInstalledArial();
    vi.mocked(scanSystemFonts).mockRejectedValueOnce(new Error("Denied"));
    vi.mocked(writeCollectedFile).mockRejectedValue(new Error("Disk full"));
    renderDialog();
    await start("enumerating the installed fonts: Error: Denied");
    await choose("Copy fonts to zipped archive");
    await userEvent.type(destination(), "/out");
    await start("Could not collect the fonts: Error: Disk full");
  });

  it("opens the help page and closes", async () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    const store = renderDialog();
    await click("Help");
    expect(open).toHaveBeenCalledWith(
      expect.stringContaining("fonts_collector"),
      "_blank",
      "noopener",
    );
    vi.mocked(isTauri).mockReturnValue(true);
    vi.mocked(invoke).mockRejectedValue("blocked");
    await click("Help");
    await waitFor(() =>
      expect(notify).toHaveBeenCalledWith(expect.stringContaining("blocked")),
    );
    await click("Close");
    expect(store.get(dialogAtom)).toBeNull();
    open.mockRestore();
  });
});
