import { MantineProvider } from "@mantine/core";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createStore, Provider } from "jotai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { theme } from "@/config/theme";
import { MacrosDialog } from "@/modules/automation/components/MacrosDialog";
import { macroSourcesAtom } from "@/modules/automation/state/macros";
import {
  listLuaMacros,
  runLuaMacro,
} from "@/modules/automation/utils/luaRuntime";
import { scriptAtom } from "@/modules/ass/state/script";
import { createEmptyScript, createSubtitleItem } from "@/modules/ass/utils/ass";
import { dialogAtom, selectedIdsAtom } from "@/state/ui";
import {
  loadedMediaFileAtom,
  videoResolutionAtom,
} from "@/modules/media/state/media";
import { waveformAtom } from "@/modules/media/state/waveform";
import { decodeMonoSamples } from "@/modules/media/utils/media";
import { open, save } from "@tauri-apps/plugin-dialog";
import { readTextFile, writeTextFile } from "@tauri-apps/plugin-fs";
import { invoke } from "@tauri-apps/api/core";

const env = vi.hoisted(() => ({ tauri: false }));

vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(),
  isTauri: () => env.tauri,
}));
vi.mock("@tauri-apps/plugin-dialog", () => ({
  open: vi.fn(),
  save: vi.fn(),
}));
vi.mock("@tauri-apps/plugin-fs", () => ({
  readTextFile: vi.fn(),
  writeTextFile: vi.fn(),
}));
vi.mock("@/modules/automation/utils/luaRuntime", () => ({
  listLuaMacros: vi.fn(),
  runLuaMacro: vi.fn(),
}));
vi.mock("@/modules/media/utils/media", () => ({
  decodeMonoSamples: vi.fn(),
}));

const SOURCE = { id: "src1", name: "tools.lua", code: "-- lua" };

const listing = JSON.stringify({
  entries: [
    { name: "Macro One", description: "Does one thing", kind: "macro" },
    { name: "Filter Two", description: "", kind: "filter" },
  ],
});

const finished = (overrides: Record<string, unknown> = {}) =>
  JSON.stringify({
    cancelled: false,
    lines: [{ class: "info", key: "Title", value: "Changed" }],
    selected: ["a"],
    log: ["ran ok"],
    files_written: [],
    ...overrides,
  });

const pending = (pending_dialog: Record<string, unknown>) =>
  JSON.stringify({ cancelled: false, pending_dialog, log: [] });

const renderDialog = (
  sources = [SOURCE],
  setup?: (store: ReturnType<typeof createStore>) => void,
) => {
  const store = createStore();
  store.set(macroSourcesAtom, sources);
  store.set(scriptAtom, createEmptyScript());
  store.set(selectedIdsAtom, ["a"]);
  store.set(dialogAtom, "macros");
  setup?.(store);
  render(
    <Provider store={store}>
      <MantineProvider theme={theme}>
        <MacrosDialog />
      </MantineProvider>
    </Provider>,
  );
  return store;
};

const chooseAndRun = async (name: string | RegExp = "Macro One") => {
  await userEvent.click(await screen.findByRole("radio", { name }));
  await userEvent.click(screen.getByRole("button", { name: "Run" }));
};

const lastInput = (call = 0) =>
  JSON.parse(vi.mocked(runLuaMacro).mock.calls[call][0].input);

beforeEach(() => {
  vi.resetAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
  env.tauri = false;
  Object.defineProperty(document, "fonts", {
    configurable: true,
    value: new EventTarget(),
  });
  vi.mocked(listLuaMacros).mockResolvedValue(listing);
  vi.mocked(runLuaMacro).mockResolvedValue(finished());
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    value: vi.fn(() => "blob:test"),
  });
  Object.defineProperty(URL, "revokeObjectURL", {
    configurable: true,
    value: vi.fn(),
  });
});

describe("MacrosDialog sources", () => {
  it("lists the macros each source registers and marks filters", async () => {
    renderDialog();
    await screen.findByRole("radio", { name: "Macro One" });
    expect(screen.getAllByText("tools.lua").length).toBeGreaterThan(0);
    expect(screen.getByText("Does one thing")).toBeTruthy();
    expect(screen.getByText("Filter")).toBeTruthy();
    expect(listLuaMacros).toHaveBeenCalledWith("-- lua");
  });

  it("shows the parse error for a source that fails to list", async () => {
    vi.mocked(listLuaMacros).mockRejectedValue(
      new Error("syntax error line 3"),
    );
    renderDialog();
    expect(await screen.findByText("syntax error line 3")).toBeTruthy();
    expect(
      screen.getByText("Add a source that registers at least one macro."),
    ).toBeTruthy();
  });

  it("adds a pasted macro as a new source and clears the paste box", async () => {
    const store = renderDialog([]);
    expect(screen.getByText("No macros added yet.")).toBeTruthy();
    const addButton = screen.getByRole("button", { name: "Add pasted macro" });
    expect((addButton as HTMLButtonElement).disabled).toBe(true);

    const nameInput = screen.getByRole("textbox", { name: "Paste a macro" });
    await userEvent.clear(nameInput);
    await userEvent.type(nameInput, "my-macro.lua");
    const code = screen.getByPlaceholderText("aegisub.register_macro(...)");
    await userEvent.type(code, "aegisub.register_macro('X', 'd', f)");
    await userEvent.click(addButton);

    await waitFor(() => expect(store.get(macroSourcesAtom)).toHaveLength(1));
    expect(store.get(macroSourcesAtom)[0]).toMatchObject({
      name: "my-macro.lua",
      code: "aegisub.register_macro('X', 'd', f)",
    });
    expect(listLuaMacros).toHaveBeenCalledWith(
      "aegisub.register_macro('X', 'd', f)",
    );
    expect((code as HTMLTextAreaElement).value).toBe("");
  });

  it("removes a source and clears the chosen macro that came from it", async () => {
    const store = renderDialog();
    await chooseAndRun();
    await userEvent.click(
      screen.getByRole("button", { name: "Remove tools.lua" }),
    );
    expect(store.get(macroSourcesAtom)).toEqual([]);
    expect(screen.getByText("No macros added yet.")).toBeTruthy();
  });

  it("reads a folder through the Tauri backend on desktop", async () => {
    env.tauri = true;
    vi.mocked(open).mockResolvedValue("/macros");
    vi.mocked(invoke).mockResolvedValue([{ name: "a.lua", code: "-- a" }]);
    const store = renderDialog([]);
    await userEvent.click(screen.getByRole("button", { name: "Add folder" }));
    await waitFor(() => expect(store.get(macroSourcesAtom)).toHaveLength(1));
    expect(invoke).toHaveBeenCalledWith("read_lua_folder", { path: "/macros" });
    expect(store.get(macroSourcesAtom)[0].name).toBe("a.lua");
  });

  it("shows an error when the desktop folder cannot be read", async () => {
    env.tauri = true;
    vi.mocked(open).mockResolvedValue("/macros");
    vi.mocked(invoke).mockRejectedValue(new Error("permission denied"));
    renderDialog([]);
    await userEvent.click(screen.getByRole("button", { name: "Add folder" }));
    expect(await screen.findByText("permission denied")).toBeTruthy();
    expect(screen.getByText("Macro failed")).toBeTruthy();
  });

  it("keeps only .lua files chosen from a web folder", async () => {
    const store = renderDialog([]);
    const input = document.querySelector(
      'input[type="file"][accept=".lua"]',
    ) as HTMLInputElement;
    const lua = new File(["-- x"], "x.lua", { type: "text/plain" });
    const txt = new File(["hello"], "notes.txt", { type: "text/plain" });
    fireEvent.change(input, { target: { files: [lua, txt] } });
    await waitFor(() => expect(store.get(macroSourcesAtom)).toHaveLength(1));
    expect(store.get(macroSourcesAtom)[0]).toMatchObject({
      name: "x.lua",
      code: "-- x",
    });
  });
});

describe("MacrosDialog running", () => {
  it("disables Run until a macro is chosen", async () => {
    renderDialog();
    await screen.findByRole("radio", { name: "Macro One" });
    const run = screen.getByRole("button", {
      name: "Run",
    }) as HTMLButtonElement;
    expect(run.disabled).toBe(true);
    await userEvent.click(screen.getByRole("radio", { name: "Macro One" }));
    expect(run.disabled).toBe(false);
  });

  it("runs the chosen macro and shows its preview and log", async () => {
    renderDialog();
    await chooseAndRun();

    expect(await screen.findByText("Preview: Macro One")).toBeTruthy();
    expect(
      screen.getByText(
        "0 lines changed, 0 added, 0 removed, script info or styles changed",
      ),
    ).toBeTruthy();
    expect(screen.getByText("ran ok")).toBeTruthy();
    expect(runLuaMacro).toHaveBeenCalledWith(
      expect.objectContaining({ code: "-- lua", macroIndex: 0 }),
    );
    expect(lastInput().selected).toEqual(["a"]);
  });

  it("passes the index of a second macro in the source", async () => {
    renderDialog();
    await chooseAndRun(/Filter Two/);
    await screen.findByText("Preview: Filter Two");
    expect(vi.mocked(runLuaMacro).mock.calls[0][0].macroIndex).toBe(1);
  });

  it("reports a cancelled macro and leaves Apply disabled", async () => {
    vi.mocked(runLuaMacro).mockResolvedValue(
      JSON.stringify({ cancelled: true, log: [] }),
    );
    renderDialog();
    await chooseAndRun();
    expect(await screen.findByText("Macro One cancelled")).toBeTruthy();
    expect(screen.getByText("No changes were made.")).toBeTruthy();
    expect(
      (screen.getByRole("button", { name: "Apply" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });

  it("shows the error when the macro throws", async () => {
    vi.mocked(runLuaMacro).mockRejectedValue(new Error("boom"));
    renderDialog();
    await chooseAndRun();
    expect(await screen.findByText("boom")).toBeTruthy();
  });

  it("discards a preview without changing the script", async () => {
    const store = renderDialog();
    await chooseAndRun();
    await userEvent.click(
      await screen.findByRole("button", { name: "Discard" }),
    );
    expect(screen.queryByText("Preview: Macro One")).toBeNull();
    expect(store.get(scriptAtom).info.Title).toBeUndefined();
  });

  it("applies the preview to the script and closes the dialog", async () => {
    const store = renderDialog();
    await chooseAndRun();
    await screen.findByText("Preview: Macro One");
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));

    await waitFor(() => expect(store.get(dialogAtom)).toBeNull());
    expect(store.get(scriptAtom).info.Title).toBe("Changed");
    expect(store.get(selectedIdsAtom)).toEqual(["a"]);
  });

  it("downloads files the macro wrote on web instead of writing to disk", async () => {
    vi.mocked(runLuaMacro).mockResolvedValue(
      finished({
        files_written: [{ path: "C:\\out\\result.txt", text: "data" }],
      }),
    );
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
    const store = renderDialog();
    await chooseAndRun();
    expect(await screen.findByText("Writes C:\\out\\result.txt")).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: "Apply" }));
    await waitFor(() => expect(store.get(dialogAtom)).toBeNull());
    expect(click).toHaveBeenCalledTimes(1);
    expect(writeTextFile).not.toHaveBeenCalled();
    click.mockRestore();
  });

  it("writes files the macro asked for to disk on desktop", async () => {
    env.tauri = true;
    vi.mocked(runLuaMacro).mockResolvedValue(
      finished({ files_written: [{ path: "/out/result.txt", text: "data" }] }),
    );
    const store = renderDialog();
    await chooseAndRun();
    await screen.findByText("Writes /out/result.txt");
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));
    await waitFor(() => expect(store.get(dialogAtom)).toBeNull());
    expect(writeTextFile).toHaveBeenCalledWith("/out/result.txt", "data");
  });

  it("keeps the dialog open and shows the error when a file write fails", async () => {
    env.tauri = true;
    vi.mocked(writeTextFile).mockRejectedValue(new Error("disk full"));
    vi.mocked(runLuaMacro).mockResolvedValue(
      finished({ files_written: [{ path: "/out/a.txt", text: "x" }] }),
    );
    const store = renderDialog();
    await chooseAndRun();
    await screen.findByText("Writes /out/a.txt");
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(await screen.findByText("disk full")).toBeTruthy();
    expect(store.get(dialogAtom)).toBe("macros");
  });

  it("asks a config dialog for answers and reruns the macro with them", async () => {
    vi.mocked(runLuaMacro)
      .mockResolvedValueOnce(
        pending({
          kind: "config",
          controls: [
            { class: "label", label: "Hint text" },
            { class: "edit", name: "text", label: "Text" },
            { class: "checkbox", name: "flag", label: "Flag", value: false },
            {
              class: "dropdown",
              name: "mode",
              label: "Mode",
              items: ["a", "b"],
              value: "a",
            },
            { class: "floatedit", name: "ratio", label: "Ratio", value: 1.5 },
            { class: "slider", name: "nope" },
          ],
          buttons: ["OK", "Cancel"],
        }),
      )
      .mockResolvedValueOnce(finished());
    renderDialog();
    await chooseAndRun();

    expect(await screen.findByText("Macro dialog")).toBeTruthy();
    expect(screen.getByText("Hint text")).toBeTruthy();
    expect(screen.getByText("Unsupported control: slider")).toBeTruthy();

    await userEvent.type(screen.getByRole("textbox", { name: "Text" }), "hi");
    await userEvent.click(screen.getByRole("checkbox", { name: "Flag" }));
    await userEvent.click(screen.getByRole("button", { name: "OK" }));

    await screen.findByText("Preview: Macro One");
    expect(runLuaMacro).toHaveBeenCalledTimes(2);
    expect(lastInput(1).dialogs).toEqual([
      {
        button: "OK",
        results: { text: "hi", flag: true, mode: "a", ratio: 1.5 },
      },
    ]);
  });

  it("uses the desktop file picker and replays the chosen file", async () => {
    env.tauri = true;
    vi.mocked(runLuaMacro)
      .mockResolvedValueOnce(
        pending({
          kind: "open",
          title: "Pick",
          default_dir: "",
          default_file: "",
          wildcards: "Text (*.txt)|*.txt|All (*.*)|*.*",
        }),
      )
      .mockResolvedValueOnce(finished());
    vi.mocked(open).mockResolvedValue("/data/in.txt");
    vi.mocked(readTextFile).mockResolvedValue("file body");
    renderDialog();
    await chooseAndRun();

    await screen.findByText("Preview: Macro One");
    expect(open).toHaveBeenCalledWith(
      expect.objectContaining({
        filters: [{ name: "Text (*.txt)", extensions: ["txt"] }],
      }),
    );
    expect(lastInput(1).file_dialogs).toEqual([{ value: "/data/in.txt" }]);
    expect(lastInput(1).files).toEqual({ "/data/in.txt": "file body" });
  });

  it("uses the desktop save dialog and passes the chosen path", async () => {
    env.tauri = true;
    vi.mocked(runLuaMacro)
      .mockResolvedValueOnce(
        pending({
          kind: "save",
          title: "Save",
          default_dir: "/out",
          default_file: "result.ass",
          wildcards: "*.ass|*.ass",
        }),
      )
      .mockResolvedValueOnce(finished());
    vi.mocked(save).mockResolvedValue("/out/chosen.ass");
    renderDialog();
    await chooseAndRun();
    await screen.findByText("Preview: Macro One");
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ defaultPath: "/out/result.ass" }),
    );
    expect(lastInput(1).file_dialogs).toEqual([{ value: "/out/chosen.ass" }]);
  });

  it("reports a cancelled desktop file picker as nil to the macro", async () => {
    env.tauri = true;
    vi.mocked(runLuaMacro)
      .mockResolvedValueOnce(
        pending({
          kind: "open",
          title: "Pick",
          default_dir: "",
          default_file: "",
          wildcards: "*.*|*.*",
        }),
      )
      .mockResolvedValueOnce(finished());
    vi.mocked(open).mockResolvedValue(null);
    renderDialog();
    await chooseAndRun();
    await screen.findByText("Preview: Macro One");
    expect(open).toHaveBeenCalledWith(expect.objectContaining({ filters: [] }));
    expect(lastInput(1).file_dialogs).toEqual([{}]);
  });

  it("waits for a web file picker and sends the picked file's text", async () => {
    vi.mocked(runLuaMacro)
      .mockResolvedValueOnce(
        pending({
          kind: "open",
          title: "Pick a subtitle",
          default_dir: "",
          default_file: "",
          wildcards: "Subs (*.ass)|*.ass",
        }),
      )
      .mockResolvedValueOnce(finished());
    renderDialog();
    await chooseAndRun();

    expect(await screen.findByText("Pick a subtitle")).toBeTruthy();
    expect(runLuaMacro).toHaveBeenCalledTimes(1);

    const input = document.querySelector(
      'input[type="file"][accept=".ass"]',
    ) as HTMLInputElement;
    const file = new File(["[Script Info]"], "a.ass", { type: "text/plain" });
    fireEvent.change(input, { target: { files: [file] } });

    await screen.findByText("Preview: Macro One");
    expect(lastInput(1).file_dialogs).toEqual([{ value: "a.ass" }]);
    expect(lastInput(1).files).toEqual({ "a.ass": "[Script Info]" });
  });

  it("answers a web save picker with the typed file name", async () => {
    vi.mocked(runLuaMacro)
      .mockResolvedValueOnce(
        pending({
          kind: "save",
          title: "Save as",
          default_dir: "",
          default_file: "out.txt",
          wildcards: "*.*|*.*",
        }),
      )
      .mockResolvedValueOnce(finished());
    renderDialog();
    await chooseAndRun();

    const nameInput = await screen.findByRole("textbox", { name: "File name" });
    expect((nameInput as HTMLInputElement).value).toBe("out.txt");
    await userEvent.clear(nameInput);
    await userEvent.type(nameInput, "  final.txt  ");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    await screen.findByText("Preview: Macro One");
    expect(lastInput(1).file_dialogs).toEqual([{ value: "final.txt" }]);
  });

  it("cancels a web file picker so the macro sees nil", async () => {
    vi.mocked(runLuaMacro)
      .mockResolvedValueOnce(
        pending({
          kind: "open",
          title: "Pick",
          default_dir: "",
          default_file: "",
          wildcards: "*.*|*.*",
        }),
      )
      .mockResolvedValueOnce(finished());
    renderDialog();
    await chooseAndRun();
    await userEvent.click(
      await screen.findByRole("button", { name: "Cancel" }),
    );
    await screen.findByText("Preview: Macro One");
    expect(lastInput(1).file_dialogs).toEqual([{}]);
  });
});

describe("MacrosDialog branch behavior", () => {
  it("ignores a cancelled desktop folder dialog", async () => {
    env.tauri = true;
    vi.mocked(open).mockResolvedValue(null);
    renderDialog([]);
    await userEvent.click(screen.getByRole("button", { name: "Add folder" }));
    await waitFor(() => expect(open).toHaveBeenCalled());
    expect(invoke).not.toHaveBeenCalled();
    expect(screen.getByText("No macros added yet.")).toBeTruthy();
  });

  it("adds nothing when the web folder has no .lua files", async () => {
    renderDialog([]);
    const input = document.querySelector(
      'input[type="file"][accept=".lua"]',
    ) as HTMLInputElement;
    const txt = new File(["hello"], "notes.txt", { type: "text/plain" });
    await act(async () => {
      fireEvent.change(input, { target: { files: [txt] } });
    });
    expect(screen.getByText("No macros added yet.")).toBeTruthy();
    expect(listLuaMacros).not.toHaveBeenCalled();
  });

  it("keeps the chosen macro when a different source is removed", async () => {
    vi.mocked(listLuaMacros).mockImplementation(async (code: string) =>
      code === "-- extra"
        ? JSON.stringify({
            entries: [{ name: "Extra", description: "", kind: "macro" }],
          })
        : listing,
    );
    renderDialog([SOURCE, { id: "src2", name: "extra.lua", code: "-- extra" }]);
    await chooseAndRun();
    await screen.findByText("Preview: Macro One");

    await userEvent.click(
      screen.getByRole("button", { name: "Remove extra.lua" }),
    );
    const radio = screen.getByRole("radio", {
      name: "Macro One",
    }) as HTMLInputElement;
    expect(radio.checked).toBe(true);
    expect(
      (screen.getByRole("button", { name: "Run" }) as HTMLButtonElement)
        .disabled,
    ).toBe(false);
  });

  it("names a pasted macro pasted-macro.lua when the name is blank", async () => {
    const store = renderDialog([]);
    const nameInput = screen.getByRole("textbox", { name: "Paste a macro" });
    await userEvent.clear(nameInput);
    await userEvent.type(
      screen.getByPlaceholderText("aegisub.register_macro(...)"),
      "x",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Add pasted macro" }),
    );
    await waitFor(() => expect(store.get(macroSourcesAtom)).toHaveLength(1));
    expect(store.get(macroSourcesAtom)[0].name).toBe("pasted-macro.lua");
  });

  it("shows a non-Error listing failure as the source's message", async () => {
    vi.mocked(listLuaMacros).mockRejectedValue("bad header");
    renderDialog();
    expect(await screen.findByText("bad header")).toBeTruthy();
  });

  it("titles the preview with the source name when the macro has no name", async () => {
    vi.mocked(listLuaMacros).mockResolvedValue(
      JSON.stringify({
        entries: [{ name: "", description: "", kind: "macro" }],
      }),
    );
    renderDialog();
    await userEvent.click(await screen.findByRole("radio"));
    await userEvent.click(screen.getByRole("button", { name: "Run" }));
    expect(await screen.findByText("Preview: tools.lua")).toBeTruthy();
  });

  it("clears the preview when a different macro is chosen", async () => {
    renderDialog();
    await chooseAndRun();
    await screen.findByText("Preview: Macro One");
    await userEvent.click(screen.getByRole("radio", { name: /Filter Two/ }));
    expect(screen.queryByText("Preview: Macro One")).toBeNull();
  });

  it("reports a non-Error run failure as its string value", async () => {
    vi.mocked(runLuaMacro).mockRejectedValue("plain failure");
    renderDialog();
    await chooseAndRun();
    expect(await screen.findByText("plain failure")).toBeTruthy();
  });

  it("passes video size, audio peaks and decoded samples to a macro that uses audio_samples", async () => {
    const samples = new Int16Array([1, 2, 3]);
    vi.mocked(decodeMonoSamples).mockResolvedValue(samples);
    const file = new File(["wav"], "a.wav");
    renderDialog(
      [{ id: "src1", name: "audio.lua", code: "audio_samples()" }],
      (store) => {
        store.set(videoResolutionAtom, { x: 1920, y: 1080 });
        store.set(waveformAtom, {
          peaks: new Float32Array([0.1, 0.2]),
          peaksPerSecond: 50,
        });
        store.set(loadedMediaFileAtom, file);
      },
    );
    await chooseAndRun();
    await screen.findByText("Preview: Macro One");

    expect(decodeMonoSamples).toHaveBeenCalledWith(file);
    expect(vi.mocked(runLuaMacro).mock.calls[0][0].media.samples).toBe(samples);
    expect(lastInput().video).toEqual({ width: 1920, height: 1080 });
    expect(lastInput().audio).toEqual({ peaks_per_second: 50, count: 2 });
  });

  it("runs a macro without decoding audio when it never asks for audio_samples", async () => {
    renderDialog([SOURCE], (store) => {
      store.set(loadedMediaFileAtom, new File(["wav"], "a.wav"));
    });
    await chooseAndRun();
    await screen.findByText("Preview: Macro One");
    expect(decodeMonoSamples).not.toHaveBeenCalled();
    expect(vi.mocked(runLuaMacro).mock.calls[0][0].media.samples).toBeNull();
  });

  it("still runs a macro that uses audio_samples when decoding fails", async () => {
    vi.mocked(decodeMonoSamples).mockRejectedValue(new Error("no audio"));
    renderDialog(
      [{ id: "src1", name: "audio.lua", code: "audio_samples()" }],
      (store) => {
        store.set(loadedMediaFileAtom, new File(["wav"], "a.wav"));
      },
    );
    await chooseAndRun();
    await screen.findByText("Preview: Macro One");
    expect(vi.mocked(runLuaMacro).mock.calls[0][0].media.samples).toBeNull();
  });

  it("uses a singular line count and omits header changes when only one line changed", async () => {
    const item = createSubtitleItem({ start: 0, end: 1000, text: "old" });
    vi.mocked(runLuaMacro).mockResolvedValue(
      finished({
        lines: [
          {
            class: "dialogue",
            id: item.id,
            start_time: 0,
            end_time: 1000,
            text: "new",
          },
        ],
      }),
    );
    renderDialog([SOURCE], (store) => {
      store.set(scriptAtom, {
        ...createEmptyScript(),
        info: {},
        styles: [],
        events: [item],
      });
    });
    await chooseAndRun();
    expect(
      await screen.findByText("1 line changed, 0 added, 0 removed"),
    ).toBeTruthy();
  });

  it("uses a plural selection count for several selected lines", async () => {
    renderDialog([SOURCE], (store) => {
      store.set(selectedIdsAtom, ["a", "b"]);
    });
    expect(await screen.findByText("Runs on 2 selected lines.")).toBeTruthy();
  });

  it("answers a config dialog with textbox, number, dropdown and checkbox values", async () => {
    vi.mocked(runLuaMacro)
      .mockResolvedValueOnce(
        pending({
          kind: "config",
          controls: [
            { class: "textbox", name: "notes", label: "Notes", value: "line1" },
            { class: "intedit", name: "count", label: "Count", value: 3 },
            { class: "intedit", name: "blank", label: "Blank" },
            {
              class: "dropdown",
              name: "mode",
              label: "Mode",
              items: ["a", "b"],
              value: "a",
            },
            { class: "dropdown", name: "empty", label: "Empty" },
            { class: "checkbox", name: "on", label: "On", value: true },
          ],
          buttons: ["OK"],
        }),
      )
      .mockResolvedValueOnce(finished());
    renderDialog();
    await chooseAndRun();

    expect(await screen.findByRole("textbox", { name: "Notes" })).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "Empty" })).toBeTruthy();
    expect(
      (screen.getByRole("checkbox", { name: "On" }) as HTMLInputElement)
        .checked,
    ).toBe(true);
    expect((screen.getByLabelText("Blank") as HTMLInputElement).value).toBe(
      "0",
    );

    await userEvent.type(screen.getByRole("textbox", { name: "Notes" }), "!");
    await userEvent.clear(screen.getByLabelText("Count"));
    await userEvent.type(screen.getByLabelText("Count"), "7");
    await userEvent.click(screen.getByRole("combobox", { name: "Mode" }));
    await userEvent.click(
      await screen.findByText("b", { selector: "[role='option'] span" }),
    );
    await userEvent.click(screen.getByRole("checkbox", { name: "On" }));
    await userEvent.click(screen.getByRole("button", { name: "OK" }));

    await screen.findByText("Preview: Macro One");
    expect(lastInput(1).dialogs).toEqual([
      {
        button: "OK",
        results: {
          notes: "line1!",
          count: 7,
          mode: "b",
          empty: undefined,
          on: false,
        },
      },
    ]);
  });

  it("ignores typing into a control that has no name", async () => {
    vi.mocked(runLuaMacro)
      .mockResolvedValueOnce(
        pending({
          kind: "config",
          controls: [
            { class: "edit", label: "Anonymous", value: "seed" },
            { class: "edit", name: "named", label: "Named" },
          ],
          buttons: ["OK"],
        }),
      )
      .mockResolvedValueOnce(finished());
    renderDialog();
    await chooseAndRun();

    const anonymous = await screen.findByRole("textbox", { name: "Anonymous" });
    await userEvent.type(anonymous, "zzz");
    await userEvent.type(screen.getByRole("textbox", { name: "Named" }), "x");
    expect((anonymous as HTMLInputElement).value).toBe("seed");
    await userEvent.click(screen.getByRole("button", { name: "OK" }));

    await screen.findByText("Preview: Macro One");
    expect(lastInput(1).dialogs).toEqual([
      { button: "OK", results: { named: "x" } },
    ]);
  });

  it("uses the desktop save dialog's bare file name when no folder is given", async () => {
    env.tauri = true;
    vi.mocked(runLuaMacro)
      .mockResolvedValueOnce(
        pending({
          kind: "save",
          title: "Save",
          default_dir: "",
          default_file: "result.ass",
          wildcards: "*.ass|*.ass",
        }),
      )
      .mockResolvedValueOnce(finished());
    vi.mocked(save).mockResolvedValue(null);
    renderDialog();
    await chooseAndRun();
    await screen.findByText("Preview: Macro One");
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ defaultPath: "result.ass" }),
    );
    expect(lastInput(1).file_dialogs).toEqual([{}]);
  });

  it("reads every picked file from a multi-select desktop open dialog", async () => {
    env.tauri = true;
    vi.mocked(runLuaMacro)
      .mockResolvedValueOnce(
        pending({
          kind: "open",
          title: "Pick many",
          default_dir: "/data",
          default_file: "",
          allow_multiple: true,
          wildcards: "Text (*.txt)|*.txt",
        }),
      )
      .mockResolvedValueOnce(finished());
    vi.mocked(open).mockResolvedValue(["/data/a.txt", "/data/b.txt"]);
    vi.mocked(readTextFile).mockImplementation(async (path) =>
      String(path).endsWith("a.txt") ? "A" : "B",
    );
    renderDialog();
    await chooseAndRun();
    await screen.findByText("Preview: Macro One");
    expect(open).toHaveBeenCalledWith(
      expect.objectContaining({ defaultPath: "/data", multiple: true }),
    );
    expect(lastInput(1).file_dialogs).toEqual([
      { value: ["/data/a.txt", "/data/b.txt"] },
    ]);
    expect(lastInput(1).files).toEqual({
      "/data/a.txt": "A",
      "/data/b.txt": "B",
    });
  });

  it("uses a fallback title and sends nil when the web picker gets no files", async () => {
    vi.mocked(runLuaMacro)
      .mockResolvedValueOnce(
        pending({
          kind: "open",
          title: "",
          default_dir: "",
          default_file: "",
          wildcards: "Subs (*.ass)|*.ass",
        }),
      )
      .mockResolvedValueOnce(finished());
    renderDialog();
    await chooseAndRun();
    expect(await screen.findByText("Choose a file")).toBeTruthy();

    const input = document.querySelector(
      'input[type="file"][accept=".ass"]',
    ) as HTMLInputElement;
    fireEvent.change(input, { target: { files: [] } });
    await screen.findByText("Preview: Macro One");
    expect(lastInput(1).file_dialogs).toEqual([{}]);
  });

  it("sends every picked web file when the dialog allows multiple files", async () => {
    vi.mocked(runLuaMacro)
      .mockResolvedValueOnce(
        pending({
          kind: "open",
          title: "Pick many",
          default_dir: "",
          default_file: "",
          allow_multiple: true,
          wildcards: "Subs (*.ass)|*.ass",
        }),
      )
      .mockResolvedValueOnce(finished());
    renderDialog();
    await chooseAndRun();
    await screen.findByText("Pick many");

    const input = document.querySelector(
      'input[type="file"][accept=".ass"]',
    ) as HTMLInputElement;
    fireEvent.change(input, {
      target: {
        files: [new File(["A"], "a.ass"), new File(["B"], "b.ass")],
      },
    });
    await screen.findByText("Preview: Macro One");
    expect(lastInput(1).file_dialogs).toEqual([{ value: ["a.ass", "b.ass"] }]);
    expect(lastInput(1).files).toEqual({ "a.ass": "A", "b.ass": "B" });
  });

  it("sends nil when the web save name is cleared", async () => {
    vi.mocked(runLuaMacro)
      .mockResolvedValueOnce(
        pending({
          kind: "save",
          title: "Save as",
          default_dir: "",
          default_file: "out.txt",
          wildcards: "*.*|*.*",
        }),
      )
      .mockResolvedValueOnce(finished());
    renderDialog();
    await chooseAndRun();
    await userEvent.clear(
      await screen.findByRole("textbox", { name: "File name" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("Preview: Macro One");
    expect(lastInput(1).file_dialogs).toEqual([{}]);
  });

  it("downloads a macro file under a fallback name when its path has no file name", async () => {
    vi.mocked(runLuaMacro).mockResolvedValue(
      finished({ files_written: [{ path: "C:\\out\\", text: "data" }] }),
    );
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => undefined);
    const store = renderDialog();
    await chooseAndRun();
    await screen.findByText("Writes C:\\out\\");
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));
    await waitFor(() => expect(store.get(dialogAtom)).toBeNull());
    expect(
      click.mock.contexts.map((a) => (a as HTMLAnchorElement).download),
    ).toEqual(["macro-output.txt"]);
    click.mockRestore();
  });
});
