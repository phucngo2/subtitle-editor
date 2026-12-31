import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { open, save } from "@tauri-apps/plugin-dialog";
import { readTextFile, writeTextFile } from "@tauri-apps/plugin-fs";
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  Group,
  NumberInput,
  Radio,
  Select,
  Stack,
  Text,
  TextInput,
  Textarea,
  ActionIcon,
  Tooltip,
} from "@mantine/core";
import { FolderOpen, Play, Trash2 } from "lucide-react";
import {
  DialogContent,
  DialogFooter,
  DialogLayout,
} from "@/components/DialogLayout";
import { scriptAtom } from "@/modules/ass/state/script";
import { frameRateAtom } from "@/modules/timeline/state/frameRate";
import { frameTimesAtom } from "@/modules/media/state/frameTimes";
import {
  audioTrackFileAtom,
  loadedMediaFileAtom,
  videoResolutionAtom,
} from "@/modules/media/state/media";
import { decodeMonoSamples } from "@/modules/media/utils/media";
import { waveformAtom } from "@/modules/media/state/waveform";
import { dialogAtom, selectedIdsAtom } from "@/state/ui";
import { isMobileUserAgent } from "@/modules/update/utils/update";
import {
  macroSourcesAtom,
  type MacroSource,
} from "@/modules/automation/state/macros";
import {
  applyMacroOutput,
  buildMacroInput,
  parseMacroListing,
  type DialogControl,
  type FileWrite,
  type MacroListing,
  type MacroRunResult,
  type PendingConfigDialog,
  type PendingDialog,
  type PendingFileDialog,
} from "@/modules/automation/utils/luaBridge";
import {
  listLuaMacros,
  runLuaMacro,
} from "@/modules/automation/utils/luaRuntime";
import type { DialogAnswer } from "@/modules/automation/types/lua";
import type { FileDialogAnswer } from "@/modules/automation/utils/luaBridge";

type CatalogEntry = { entries: MacroListing["entries"] } | { error: string };

/** A run that finished, as opposed to one waiting for a dialog or file answer. */
type Finished = Exclude<MacroRunResult, { pendingDialog: PendingDialog }>;

type Preview = { name: string; result: Finished };

/** Answers recorded so far. A macro is run again from the start with these to reach its next dialog. */
type RunState = {
  dialogs: DialogAnswer[];
  fileDialogs: FileDialogAnswer[];
  /** Text of picked files, keyed by the path the picker returned. */
  files: Record<string, string>;
};

const EMPTY_RUN: RunState = { dialogs: [], fileDialogs: [], files: {} };

/** A macro waiting for the user to answer its dialog or file picker. */
type Waiting = {
  name: string;
  dialog: PendingDialog;
  state: RunState;
};

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

const newSourceId = () => crypto.randomUUID();

const describeChanges = (result: Extract<Finished, { cancelled: false }>) => {
  const { changed, added, removed, headerChanged } = result.summary;
  const parts = [
    `${changed} line${changed === 1 ? "" : "s"} changed`,
    `${added} added`,
    `${removed} removed`,
  ];
  if (headerChanged) parts.push("script info or styles changed");
  return parts.join(", ");
};

/** Renders the controls of a dialog a macro is waiting on, then reports the chosen button. */
const DialogForm = ({
  dialog,
  values,
  onValues,
  onButton,
}: {
  dialog: PendingConfigDialog;
  values: Record<string, unknown>;
  onValues: (values: Record<string, unknown>) => void;
  onButton: (button: string, values: Record<string, unknown>) => void;
}) => {
  const set = (name: string | undefined, value: unknown) => {
    if (name) onValues({ ...values, [name]: value });
  };
  const text = (control: DialogControl) =>
    String(values[control.name ?? ""] ?? control.value ?? "");

  const renderControl = (control: DialogControl, index: number) => {
    const label = typeof control.label === "string" ? control.label : undefined;
    switch (control.class) {
      case "label":
        return (
          <Text key={index} size="sm">
            {label}
          </Text>
        );
      case "edit":
        return (
          <TextInput
            key={index}
            size="xs"
            label={label}
            value={text(control)}
            onChange={(event) => set(control.name, event.currentTarget.value)}
          />
        );
      case "textbox":
        return (
          <Textarea
            key={index}
            size="xs"
            autosize
            minRows={2}
            label={label}
            value={text(control)}
            onChange={(event) => set(control.name, event.currentTarget.value)}
          />
        );
      case "dropdown": {
        const items = Array.isArray(control.items)
          ? control.items.map(String)
          : [];
        return (
          <Select
            key={index}
            size="xs"
            label={label}
            data={items}
            value={text(control)}
            allowDeselect={false}
            onChange={(value) => set(control.name, value ?? "")}
          />
        );
      }
      case "checkbox":
        return (
          <Checkbox
            key={index}
            size="xs"
            label={label}
            checked={Boolean(values[control.name ?? ""] ?? control.value)}
            onChange={(event) => set(control.name, event.currentTarget.checked)}
          />
        );
      case "intedit":
      case "floatedit":
        return (
          <NumberInput
            key={index}
            size="xs"
            label={label}
            allowDecimal={control.class === "floatedit"}
            value={Number(values[control.name ?? ""] ?? control.value ?? 0)}
            onChange={(value) => set(control.name, Number(value) || 0)}
          />
        );
      default:
        return (
          <Text key={index} size="xs" c="dimmed">
            Unsupported control: {control.class}
          </Text>
        );
    }
  };

  return (
    <Stack gap="xs">
      <Text fw={600}>Macro dialog</Text>
      {dialog.controls.map(renderControl)}
      <Group justify="flex-end">
        {dialog.buttons.map((button) => (
          <Button
            key={button}
            size="xs"
            variant={button === dialog.buttons[0] ? "filled" : "light"}
            onClick={() => onButton(button, values)}
          >
            {button}
          </Button>
        ))}
      </Group>
    </Stack>
  );
};

/**
 * Splits Aegisub's wildcard string, such as "Subtitles (*.ass)|*.ass|All files (*.*)|*.*",
 * into named filters. A "*" extension means any file.
 */
const parseWildcards = (wildcards: string) => {
  const parts = wildcards.split("|");
  const filters: { name: string; extensions: string[] }[] = [];
  for (let i = 0; i + 1 < parts.length; i += 2) {
    const extensions = parts[i + 1]
      .split(";")
      .map((pattern) => pattern.trim().replace(/^\*\./, ""))
      .filter(Boolean);
    filters.push({ name: parts[i].trim(), extensions });
  }
  return filters;
};

/** Native filters for the Tauri dialog. Tauri has no "any file" extension, so that filter is dropped. */
const desktopFilters = (wildcards: string) =>
  parseWildcards(wildcards)
    .map((filter) => ({
      name: filter.name,
      extensions: filter.extensions.filter((ext) => ext !== "*"),
    }))
    .filter((filter) => filter.extensions.length > 0);

/** The file input's accept list. Empty when any file is allowed. */
const webAccept = (wildcards: string) => {
  const filters = parseWildcards(wildcards);
  const extensions = filters.flatMap((filter) => filter.extensions);
  if (extensions.length === 0 || extensions.includes("*")) return undefined;
  return extensions.map((ext) => `.${ext}`).join(",");
};

/** Shows the native open or save dialog for a macro request. Cancelling gives nil to the macro. */
const pickDesktopFile = async (
  dialog: PendingFileDialog,
): Promise<{ answer: FileDialogAnswer; files: Record<string, string> }> => {
  const filters = desktopFilters(dialog.wildcards);
  if (dialog.kind === "save") {
    const path = await save({
      title: dialog.title,
      defaultPath: dialog.default_dir
        ? `${dialog.default_dir}/${dialog.default_file}`
        : dialog.default_file,
      filters,
    });
    return path
      ? { answer: { value: path }, files: {} }
      : { answer: {}, files: {} };
  }
  const picked = await open({
    title: dialog.title,
    defaultPath: dialog.default_dir || undefined,
    multiple: Boolean(dialog.allow_multiple),
    directory: false,
    filters,
  });
  if (!picked) return { answer: {}, files: {} };
  const paths = Array.isArray(picked) ? picked : [picked];
  const texts = await Promise.all(
    paths.map(async (path): Promise<[string, string]> => [
      path,
      await readTextFile(path),
    ]),
  );
  return {
    answer: { value: dialog.allow_multiple ? paths : paths[0] },
    files: Object.fromEntries(texts),
  };
};

/**
 * Web and mobile file picker for a macro's dialog.open or dialog.save request. The file
 * input needs a click from the user, so the macro waits here until a button is pressed.
 */
const FileDialogPanel = ({
  dialog,
  onAnswer,
}: {
  dialog: PendingFileDialog;
  onAnswer: (answer: FileDialogAnswer, files: Record<string, string>) => void;
}) => {
  const [saveName, setSaveName] = useState(dialog.default_file);
  const inputRef = useRef<HTMLInputElement>(null);

  const onFilesPicked = async (event: ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (picked.length === 0) return onAnswer({}, {});
    const texts = await Promise.all(
      picked.map(async (file): Promise<[string, string]> => [
        file.name,
        await file.text(),
      ]),
    );
    const names = picked.map((file) => file.name);
    onAnswer(
      { value: dialog.allow_multiple ? names : names[0] },
      Object.fromEntries(texts),
    );
  };

  return (
    <Stack gap="xs">
      <Text fw={600}>{dialog.title || "Choose a file"}</Text>
      {dialog.kind === "open" ? (
        <>
          <input
            ref={inputRef}
            type="file"
            hidden
            multiple={Boolean(dialog.allow_multiple)}
            accept={webAccept(dialog.wildcards)}
            onChange={onFilesPicked}
          />
          <Group justify="flex-end">
            <Button size="xs" onClick={() => inputRef.current?.click()}>
              Choose file
            </Button>
          </Group>
        </>
      ) : (
        <>
          <TextInput
            size="xs"
            label="File name"
            value={saveName}
            onChange={(event) => setSaveName(event.currentTarget.value)}
          />
          <Group justify="flex-end">
            <Button
              size="xs"
              onClick={() =>
                saveName.trim()
                  ? onAnswer({ value: saveName.trim() }, {})
                  : onAnswer({}, {})
              }
            >
              Save
            </Button>
          </Group>
        </>
      )}
      <Group justify="flex-end">
        <Button size="xs" variant="light" onClick={() => onAnswer({}, {})}>
          Cancel
        </Button>
      </Group>
    </Stack>
  );
};

/** Reads `.lua` files from a web folder or file input, keeping only Lua sources. */
const readLuaFiles = async (files: FileList) => {
  const lua = Array.from(files).filter((file) => file.name.endsWith(".lua"));
  return Promise.all(
    lua.map(async (file) => ({ name: file.name, code: await file.text() })),
  );
};

/**
 * Macros run on the current selection. Apply writes the result as one undo step.
 * Desktop can read a macro folder. Web can read a folder, and mobile only pastes.
 */
export const MacrosDialog = () => {
  const [sources, setSources] = useAtom(macroSourcesAtom);
  const [script, setScript] = useAtom(scriptAtom);
  const [selectedIds, setSelectedIds] = useAtom(selectedIdsAtom);
  const frameRate = useAtomValue(frameRateAtom);
  const frameTimes = useAtomValue(frameTimesAtom);
  const videoResolution = useAtomValue(videoResolutionAtom);
  const loadedMediaFile = useAtomValue(loadedMediaFileAtom);
  const audioTrackFile = useAtomValue(audioTrackFileAtom);
  const waveform = useAtomValue(waveformAtom);
  const setDialog = useSetAtom(dialogAtom);

  const desktop = isTauri() && !isMobileUserAgent(navigator.userAgent);
  const canPickFiles = !isMobileUserAgent(navigator.userAgent);

  const [catalog, setCatalog] = useState<Record<string, CatalogEntry>>({});
  const [chosen, setChosen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [waiting, setWaiting] = useState<Waiting | null>(null);
  const [formValues, setFormValues] = useState<Record<string, unknown>>({});
  const [pasteName, setPasteName] = useState("pasted-macro.lua");
  const [pasteCode, setPasteCode] = useState("");

  useEffect(() => {
    let active = true;
    const load = async () => {
      const entries = await Promise.all(
        sources.map(async (source): Promise<[string, CatalogEntry]> => {
          try {
            const listing = parseMacroListing(await listLuaMacros(source.code));
            return [source.id, { entries: listing.entries }];
          } catch (caught) {
            return [source.id, { error: messageOf(caught) }];
          }
        }),
      );
      if (active) setCatalog(Object.fromEntries(entries));
    };
    void load();
    return () => {
      active = false;
    };
  }, [sources]);

  const addSources = (added: { name: string; code: string }[]) => {
    if (added.length === 0) return;
    setSources((previous) => [
      ...previous,
      ...added.map((file) => ({ ...file, id: newSourceId() })),
    ]);
  };

  const removeSource = (id: string) => {
    setSources((previous) => previous.filter((source) => source.id !== id));
    if (chosen?.startsWith(`${id}:`)) setChosen(null);
  };

  const pickDesktopFolder = async () => {
    const path = await open({ directory: true, multiple: false });
    if (typeof path !== "string") return;
    try {
      const files = await invoke<{ name: string; code: string }[]>(
        "read_lua_folder",
        { path },
      );
      addSources(files);
    } catch (caught) {
      setError(messageOf(caught));
    }
  };

  const onWebFolderPicked = async (event: ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) addSources(await readLuaFiles(event.target.files));
    event.target.value = "";
  };

  const pasteMacro = () => {
    const name = pasteName.trim() || "pasted-macro.lua";
    addSources([{ name, code: pasteCode }]);
    setPasteCode("");
  };

  const findSource = (key: string): MacroSource | undefined => {
    const id = key.slice(0, key.lastIndexOf(":"));
    return sources.find((source) => source.id === id);
  };

  /**
   * Runs the chosen macro with the answers so far. A dialog it still needs is shown next.
   * A file picker on desktop opens at once; on web and mobile it waits for the user.
   */
  const run = async (state: RunState = EMPTY_RUN) => {
    if (!chosen) return;
    const source = findSource(chosen);
    if (!source) return;
    const index = Number(chosen.slice(chosen.lastIndexOf(":") + 1));
    const macro = catalog[source.id];
    const macroName =
      macro && "entries" in macro ? macro.entries[index]?.name : "";
    const name = macroName || source.name;

    setBusy(true);
    setError(null);
    setPreview(null);
    try {
      const input = buildMacroInput(script, selectedIds, {
        fps: frameRate,
        videoSize: videoResolution
          ? { width: videoResolution.x, height: videoResolution.y }
          : null,
        audio: waveform
          ? {
              peaksPerSecond: waveform.peaksPerSecond,
              count: waveform.peaks.length,
            }
          : null,
        frameCount: frameTimes.length,
        dialogs: state.dialogs,
        fileDialogs: state.fileDialogs,
        files: state.files,
      });
      // Decoding is costly, so the PCM is only read for macros that call audio_samples.
      // An attached audio track is the sound the listener hears, so it wins over the video's audio.
      const audioSource = audioTrackFile ?? loadedMediaFile;
      const samples =
        audioSource && source.code.includes("audio_samples")
          ? await decodeMonoSamples(audioSource).catch(() => null)
          : null;
      const json = await runLuaMacro({
        code: source.code,
        macroIndex: index,
        input,
        media: {
          peaks: waveform?.peaks ?? null,
          frameTimes,
          samples,
        },
      });
      const result = applyMacroOutput(script, json);
      if ("pendingDialog" in result) {
        const { pendingDialog } = result;
        if (pendingDialog.kind === "config" || !desktop) {
          setWaiting({ name, dialog: pendingDialog, state });
          setFormValues({});
          return;
        }
        const picked = await pickDesktopFile(pendingDialog);
        await run({
          dialogs: state.dialogs,
          fileDialogs: [...state.fileDialogs, picked.answer],
          files: { ...state.files, ...picked.files },
        });
        return;
      }
      setWaiting(null);
      setPreview({ name, result });
    } catch (caught) {
      setError(messageOf(caught));
    } finally {
      setBusy(false);
    }
  };

  /** Records the answer to the waiting config dialog and runs the macro again with it. */
  const answerDialog = (button: string, values: Record<string, unknown>) => {
    if (!waiting || waiting.dialog.kind !== "config") return;
    const results: Record<string, unknown> = {};
    for (const control of waiting.dialog.controls) {
      if (!control.name) continue;
      results[control.name] = values[control.name] ?? control.value;
    }
    setWaiting(null);
    void run({
      ...waiting.state,
      dialogs: [...waiting.state.dialogs, { button, results }],
    });
  };

  /** Records the answer to the waiting file picker and runs the macro again with it. */
  const answerFile = (
    answer: FileDialogAnswer,
    files: Record<string, string>,
  ) => {
    if (!waiting) return;
    setWaiting(null);
    void run({
      dialogs: waiting.state.dialogs,
      fileDialogs: [...waiting.state.fileDialogs, answer],
      files: { ...waiting.state.files, ...files },
    });
  };

  /** Writes a file the macro asked for. Desktop writes to the picked path; web and mobile download it. */
  const writeMacroFile = async (write: FileWrite) => {
    if (desktop) {
      await writeTextFile(write.path, write.text);
      return;
    }
    const url = URL.createObjectURL(
      new Blob([write.text], { type: "text/plain" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = write.path.split(/[\\/]/).pop() || "macro-output.txt";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  const apply = async () => {
    if (!preview || preview.result.cancelled) return;
    try {
      for (const write of preview.result.filesWritten) {
        await writeMacroFile(write);
      }
    } catch (caught) {
      setError(messageOf(caught));
      return;
    }
    setScript(preview.result.script);
    setSelectedIds(preview.result.selected);
    setDialog(null);
  };

  const hasMacros = Object.values(catalog).some(
    (entry) => "entries" in entry && entry.entries.length > 0,
  );

  return (
    <DialogLayout>
      <DialogContent>
        <Stack gap="xs">
          <Text fw={600}>Macro sources</Text>
          {sources.length === 0 && (
            <Text size="sm" c="dimmed">
              No macros added yet.
            </Text>
          )}
          {sources.map((source) => (
            <Group key={source.id} justify="space-between" wrap="nowrap">
              <Text size="sm" truncate>
                {source.name}
              </Text>
              <Tooltip label="Remove source">
                <ActionIcon
                  variant="subtle"
                  color="red"
                  aria-label={`Remove ${source.name}`}
                  onClick={() => removeSource(source.id)}
                >
                  <Trash2 size={16} />
                </ActionIcon>
              </Tooltip>
            </Group>
          ))}
          <Group gap="xs">
            {desktop && (
              <Button
                variant="light"
                size="xs"
                leftSection={<FolderOpen size={14} />}
                onClick={() => void pickDesktopFolder()}
              >
                Add folder
              </Button>
            )}
            {!desktop && canPickFiles && (
              <Button
                variant="light"
                size="xs"
                leftSection={<FolderOpen size={14} />}
                component="label"
              >
                Add folder
                <input
                  type="file"
                  hidden
                  multiple
                  accept=".lua"
                  {...{ webkitdirectory: "" }}
                  onChange={(event) => void onWebFolderPicked(event)}
                />
              </Button>
            )}
          </Group>
          <TextInput
            label="Paste a macro"
            size="xs"
            value={pasteName}
            onChange={(event) => setPasteName(event.currentTarget.value)}
          />
          <Textarea
            size="xs"
            autosize
            minRows={3}
            maxRows={8}
            ff="monospace"
            placeholder="aegisub.register_macro(...)"
            value={pasteCode}
            onChange={(event) => setPasteCode(event.currentTarget.value)}
          />
          <Group justify="flex-end">
            <Button
              size="xs"
              variant="light"
              disabled={pasteCode.trim() === ""}
              onClick={pasteMacro}
            >
              Add pasted macro
            </Button>
          </Group>
        </Stack>

        <Stack gap="xs">
          <Text fw={600}>Macros</Text>
          {!hasMacros && (
            <Text size="sm" c="dimmed">
              Add a source that registers at least one macro.
            </Text>
          )}
          <Radio.Group
            value={chosen ?? ""}
            onChange={(value) => {
              setChosen(value);
              setPreview(null);
              setWaiting(null);
            }}
          >
            <Stack gap="xs">
              {sources.map((source) => {
                const entry = catalog[source.id];
                if (!entry) return null;
                if ("error" in entry) {
                  return (
                    <Alert key={source.id} color="red" title={source.name}>
                      {entry.error}
                    </Alert>
                  );
                }
                return (
                  <Stack key={source.id} gap={4}>
                    <Text size="xs" c="dimmed">
                      {source.name}
                    </Text>
                    {entry.entries.map((macro, index) => (
                      <Radio
                        key={`${source.id}:${index}`}
                        value={`${source.id}:${index}`}
                        label={
                          <Group gap={6} wrap="nowrap">
                            <Text size="sm">{macro.name}</Text>
                            {macro.kind === "filter" && (
                              <Badge size="xs" variant="light">
                                Filter
                              </Badge>
                            )}
                          </Group>
                        }
                        description={macro.description}
                      />
                    ))}
                  </Stack>
                );
              })}
            </Stack>
          </Radio.Group>
          <Text size="xs" c="dimmed">
            Runs on {selectedIds.length} selected line
            {selectedIds.length === 1 ? "" : "s"}.
          </Text>
        </Stack>

        {error && (
          <Alert color="red" title="Macro failed">
            {error}
          </Alert>
        )}

        {waiting && waiting.dialog.kind === "config" && (
          <DialogForm
            dialog={waiting.dialog}
            values={formValues}
            onValues={setFormValues}
            onButton={answerDialog}
          />
        )}

        {waiting && waiting.dialog.kind !== "config" && (
          <FileDialogPanel dialog={waiting.dialog} onAnswer={answerFile} />
        )}

        {preview && preview.result.cancelled && (
          <Alert color="yellow" title={`${preview.name} cancelled`}>
            No changes were made.
          </Alert>
        )}

        {preview && !preview.result.cancelled && (
          <Stack gap="xs">
            <Text fw={600}>Preview: {preview.name}</Text>
            <Text size="sm">{describeChanges(preview.result)}</Text>
            {preview.result.filesWritten.map((write) => (
              <Text key={write.path} size="sm">
                Writes {write.path}
              </Text>
            ))}
          </Stack>
        )}

        {preview && preview.result.log.length > 0 && (
          <Stack gap={2}>
            <Text fw={600} size="sm">
              Log
            </Text>
            {preview.result.log.map((line, index) => (
              <Text key={index} size="xs" ff="monospace">
                {line}
              </Text>
            ))}
          </Stack>
        )}
      </DialogContent>
      <DialogFooter>
        {preview && (
          <Button variant="subtle" onClick={() => setPreview(null)}>
            Discard
          </Button>
        )}
        <Button
          variant="light"
          leftSection={<Play size={14} />}
          disabled={!chosen || busy}
          loading={busy}
          onClick={() => void run()}
        >
          Run
        </Button>
        <Button
          disabled={!preview || preview.result.cancelled}
          onClick={() => void apply()}
        >
          Apply
        </Button>
      </DialogFooter>
    </DialogLayout>
  );
};
