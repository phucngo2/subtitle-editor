import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createStore, Provider } from "jotai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { theme } from "@/config/theme";
import { ExportTextDialog } from "@/modules/ass/components/ExportTextDialog";
import { createEmptyScript, createSubtitleItem } from "@/modules/ass/utils/ass";
import { scriptAtom } from "@/modules/ass/state/script";
import { saveTextFile } from "@/modules/ass/utils/fileExport";
import { notify } from "@/helpers/notify";
import { dialogAtom, selectedIdsAtom } from "@/state/ui";

vi.mock("@/modules/ass/utils/fileExport", () => ({
  saveTextFile: vi.fn(),
}));
vi.mock("@/helpers/notify", () => ({ notify: vi.fn() }));

const seedStore = (events = twoEvents(), selectedIds: string[] = []) => {
  const store = createStore();
  store.set(scriptAtom, { ...createEmptyScript(), events });
  store.set(selectedIdsAtom, selectedIds);
  store.set(dialogAtom, "exportText");
  return store;
};

const twoEvents = () => [
  createSubtitleItem({
    id: "b",
    start: 3000,
    end: 4000,
    text: "{\\i1}Second\\Nline",
  }),
  createSubtitleItem({ id: "a", start: 1000, end: 2000, text: "First" }),
];

const renderDialog = (store: ReturnType<typeof createStore>) =>
  render(
    <Provider store={store}>
      <MantineProvider theme={theme} env="test">
        <ExportTextDialog />
      </MantineProvider>
    </Provider>,
  );

const chooseFormat = (label: string) =>
  userEvent.click(screen.getByRole("radio", { name: label }));

const exportButton = (name: string) =>
  screen.getByRole("button", { name }) as HTMLButtonElement;

describe("ExportTextDialog", () => {
  const writeText = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    writeText.mockReset().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    vi.mocked(saveTextFile).mockReset().mockResolvedValue(true);
  });

  it("copies the subtitles in start-time order and closes", async () => {
    const store = seedStore();
    renderDialog(store);

    expect(screen.getByText("2 subtitles will be exported")).toBeTruthy();
    await userEvent.click(exportButton("Copy"));

    expect(writeText).toHaveBeenCalledWith(
      expect.stringContaining("[0:00:01.00 - 0:00:02.00] First\n"),
    );
    expect(writeText.mock.calls[0][0]).toContain("Second line");
    expect(notify).toHaveBeenCalledWith("Copied 2 subtitles");
    expect(store.get(dialogAtom)).toBeNull();
  });

  it("omits timestamps when the option is turned off", async () => {
    renderDialog(seedStore());

    await userEvent.click(
      screen.getByRole("switch", { name: "Include timestamps" }),
    );
    await userEvent.click(exportButton("Copy"));
    expect(writeText).toHaveBeenLastCalledWith("First\nSecond line\n");
  });

  it("keeps the dialog open and reports the error when the clipboard fails", async () => {
    writeText.mockRejectedValue(new Error("denied"));
    const store = seedStore();
    renderDialog(store);

    await userEvent.click(exportButton("Copy"));

    expect(notify).toHaveBeenCalledWith("Could not write to the clipboard.");
    expect(store.get(dialogAtom)).toBe("exportText");
  });

  it("saves a Markdown list with timestamps", async () => {
    const store = seedStore();
    renderDialog(store);

    await chooseFormat("Markdown");
    await userEvent.click(exportButton("Export .md"));

    expect(saveTextFile).toHaveBeenCalledWith(
      "subtitles.md",
      "- [0:00:01.00 - 0:00:02.00] First\n- [0:00:03.00 - 0:00:04.00] Second line\n",
      "md",
    );
    expect(notify).toHaveBeenCalledWith("Exported subtitles.md (2 subtitles)");
    expect(store.get(dialogAtom)).toBeNull();
  });

  it("saves SubRip cues and hides the timestamp options", async () => {
    renderDialog(seedStore());

    await chooseFormat("SubRip");
    expect(screen.queryByText("Timestamps")).toBeNull();
    await userEvent.click(exportButton("Export .srt"));

    const [name, content, extension] = vi.mocked(saveTextFile).mock.calls[0];
    expect([name, extension]).toEqual(["subtitles.srt", "srt"]);
    expect(
      content.startsWith("1\n00:00:01,000 --> 00:00:02,000\nFirst\n"),
    ).toBe(true);
  });

  it("exports only the selected subtitles when the scope is Selected", async () => {
    renderDialog(seedStore(twoEvents(), ["b"]));

    await chooseFormat("Text");
    expect(screen.getByText("1 subtitle will be exported")).toBeTruthy();
    await userEvent.click(exportButton("Export .txt"));

    expect(saveTextFile).toHaveBeenCalledWith(
      "subtitles.txt",
      "[0:00:03.00 - 0:00:04.00] Second line\n",
      "txt",
    );
  });

  it("keeps the dialog open when the save dialog is cancelled", async () => {
    vi.mocked(saveTextFile).mockResolvedValue(false);
    const store = seedStore();
    renderDialog(store);

    await chooseFormat("WebVTT");
    await userEvent.click(exportButton("Export .vtt"));

    expect(notify).not.toHaveBeenCalled();
    expect(store.get(dialogAtom)).toBe("exportText");
  });

  it("reports a failed save", async () => {
    vi.mocked(saveTextFile).mockRejectedValue(new Error("disk full"));
    renderDialog(seedStore());

    await chooseFormat("Text");
    await userEvent.click(exportButton("Export .txt"));

    expect(notify).toHaveBeenCalledWith("Export failed: disk full");
  });

  it("disables export and explains when there are no subtitles", () => {
    renderDialog(seedStore([]));

    expect(screen.getByText("No subtitles to export")).toBeTruthy();
    expect(exportButton("Copy").disabled).toBe(true);
  });
});
