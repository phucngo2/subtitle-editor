import {
  Button,
  CloseButton,
  Fieldset,
  Group,
  Radio,
  ScrollArea,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { useEffect, useMemo, useRef, useState } from "react";
import { assFileAtom } from "@/modules/ass/state/assFile";
import { scriptAtom } from "@/modules/ass/state/script";
import { pickFiles } from "@/modules/ass/utils/pickFile";
import { isDesktopApp } from "@/modules/app/utils/quit";
import { dialogAtom } from "@/state/ui";
import { notify } from "@/helpers/notify";
import {
  DialogContent,
  DialogFooter,
  DialogLayout,
} from "@/components/DialogLayout";
import {
  addedFontFilesAtom,
  collectorActionAtom,
  collectorDestinationAtom,
  type CollectorAction,
} from "../state/fontCollector";
import {
  browseFolder,
  browseZip,
  downloadZip,
  folderDestination,
  joinPath,
  linkSystemFont,
  parentFolder,
  writeCollectedFile,
  zipDestination,
} from "../utils/collectorOutput";
import {
  embeddedFontFiles,
  embedFont,
  listEmbeddedFonts,
  removeEmbeddedFont,
} from "../utils/embeddedFonts";
import {
  copyFonts,
  findFonts,
  type CollectedFont,
  type FontSource,
  type Log,
} from "../utils/fontCollector";
import { readSystemFont, scanSystemFonts } from "../utils/systemFonts";
import { createZip } from "../utils/zip";

const FONT_ACCEPT = ".ttf,.otf,.ttc,.otc";
const HELP_URL = "https://aegisub.org/docs/latest/fonts_collector/";
const LOG_COLORS = [
  undefined,
  "var(--mantine-color-green-text)",
  "var(--mantine-color-red-text)",
  "var(--mantine-color-orange-text)",
];

export const FontCollectorDialog = () => {
  const [script, setScript] = useAtom(scriptAtom);
  const setDialog = useSetAtom(dialogAtom);
  const assFile = useAtomValue(assFileAtom);
  const [storedAction, setAction] = useAtom(collectorActionAtom);
  const [destination, setDestination] = useAtom(collectorDestinationAtom);
  const [added, setAdded] = useAtom(addedFontFilesAtom);
  const [log, setLog] = useState<{ text: string; color: number }[]>([]);
  const [running, setRunning] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);
  const embedded = useMemo(() => listEmbeddedFonts(script), [script]);
  const desktop = isDesktopApp();

  const scriptFolder =
    assFile?.kind === "path" ? parentFolder(assFile.path) : null;
  const actions: {
    value: CollectorAction;
    label: string;
    hidden?: boolean;
    disabled?: boolean;
  }[] = [
    { value: "check", label: "Check fonts for availability" },
    { value: "folder", label: "Copy fonts to folder", hidden: !desktop },
    {
      value: "scriptFolder",
      label: "Copy fonts to subtitle file's folder",
      hidden: !desktop,
      disabled: !scriptFolder,
    },
    { value: "zip", label: "Copy fonts to zipped archive" },
    {
      value: "symlink",
      label: "Symlink fonts to folder",
      hidden: !desktop || /Windows/.test(navigator.userAgent),
    },
    { value: "embed", label: "Embed fonts in the subtitle file" },
  ];
  const action = actions.some(
    (item) => item.value === storedAction && !item.hidden && !item.disabled,
  )
    ? storedAction
    : "check";
  const needsDestination =
    desktop && ["folder", "zip", "symlink"].includes(action);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [log]);

  const append: Log = (text, color = 0) =>
    setLog((entries) => [...entries, { text, color }]);

  const changeAction = (value: string) => {
    setAction(value as CollectorAction);
    if (value === "zip") setDestination(zipDestination(destination));
    else if (value === "folder" || value === "symlink")
      setDestination(folderDestination(destination));
  };

  const browse = async () => {
    try {
      const chosen = await (action === "zip" ? browseZip : browseFolder)(
        destination,
      );
      if (chosen) setDestination(chosen);
    } catch (error) {
      notify(`Could not choose a destination: ${String(error)}`);
    }
  };

  const addFiles = async () => {
    const extensions = FONT_ACCEPT.split(",");
    const files = await pickFiles(FONT_ACCEPT);
    const fonts = files.filter((file) =>
      extensions.some((ext) => file.name.toLowerCase().endsWith(ext)),
    );
    if (fonts.length < files.length)
      notify("Choose a .ttf, .otf, .ttc or .otc font file.");
    setAdded((current) => [
      ...current.filter((old) => !fonts.some((file) => file.name === old.name)),
      ...fonts,
    ]);
  };

  const fontSources = async (): Promise<FontSource[]> => {
    const sources: FontSource[] = added.map((file) => ({
      fileName: file.name,
      label: file.name,
      load: async () => new Uint8Array(await file.arrayBuffer()),
    }));
    if (desktop) {
      try {
        for (const font of await scanSystemFonts())
          sources.push({
            fileName: font.fileName,
            label: font.fileName,
            families: font.families,
            systemId: font.id,
            load: () => readSystemFont(font.id),
          });
      } catch (error) {
        append(
          `* An error occurred when enumerating the installed fonts: ${String(error)}\n`,
          2,
        );
      }
    }
    for (const font of embeddedFontFiles(script))
      sources.push({
        fileName: font.fileName,
        label: `${font.fileName} (embedded in the script)`,
        load: async () => font.decode(),
      });
    return sources;
  };

  const embed = (fonts: CollectedFont[]) => {
    let next = script;
    let failed = false;
    for (const font of fonts) {
      try {
        next = embedFont(next, font.fileName, font.bytes);
        append(`* Embedded ${font.fileName}.\n`, 1);
      } catch (error) {
        append(`* Failed to embed ${font.fileName}: ${String(error)}\n`, 2);
        failed = true;
      }
    }
    setScript(next);
    if (failed) append("Done. Some fonts could not be embedded.\n", 2);
    else append("Done. All fonts embedded.\n", 1);
  };

  const archive = async (fonts: CollectedFont[], path: string) => {
    const files = new Map<string, CollectedFont>();
    for (const font of fonts) {
      const name = font.fileName.toLowerCase();
      if (!files.has(name)) files.set(name, font);
    }
    const zip = createZip(
      [...files.values()].map(({ fileName, bytes }) => ({
        name: fileName,
        bytes,
      })),
    );
    if (desktop) await writeCollectedFile(path, zip);
    else if (!(await downloadZip(zip))) {
      append("Cancelled. No archive was saved.\n", 3);
      return;
    }
    await copyFonts(
      fonts,
      async (font) =>
        files.get(font.fileName.toLowerCase()) === font ? "copied" : "exists",
      append,
    );
  };

  const start = async () => {
    setLog([]);
    let target = destination.trim();
    if (action === "zip") target = zipDestination(target);
    if (action === "scriptFolder") target = scriptFolder as string;
    if (needsDestination) {
      if (!/^([a-z]:)?[\\/]/i.test(target)) {
        append("Invalid destination. Enter a full path.\n", 2);
        return;
      }
      setDestination(target);
    }
    setRunning(true);
    try {
      const fonts = await findFonts(script, await fontSources(), append);
      if (action === "check" || fonts.length === 0) return;
      append("\n");
      if (action === "embed") {
        append("Embedding fonts in the subtitle file...\n");
        embed(fonts);
      } else if (action === "zip") {
        append("Copying fonts to archive...\n");
        await archive(fonts, target);
      } else if (action === "symlink") {
        append("Symlinking fonts to folder...\n");
        await copyFonts(
          fonts,
          async (font) => {
            if (font.systemId === undefined)
              throw new Error("Only installed fonts can be symlinked.");
            return linkSystemFont(font.systemId, target);
          },
          append,
        );
      } else {
        append("Copying fonts to folder...\n");
        await copyFonts(
          fonts,
          (font) =>
            writeCollectedFile(joinPath(target, font.fileName), font.bytes),
          append,
        );
      }
    } catch (error) {
      append(`* Could not collect the fonts: ${String(error)}\n`, 2);
    } finally {
      setRunning(false);
    }
  };

  const help = () => {
    if (isTauri())
      void invoke("plugin:opener|open_url", { url: HELP_URL }).catch((error) =>
        notify(`Could not open the help page: ${String(error)}`),
      );
    else window.open(HELP_URL, "_blank", "noopener");
  };

  const destinationLabel = !needsDestination
    ? "N/A"
    : action === "zip"
      ? "Enter the name of the destination zip file to collect the fonts to. If a folder is entered, a default name will be used."
      : "Choose the folder where the fonts will be collected to. It will be created if it doesn't exist.";

  return (
    <DialogLayout>
      <DialogContent>
        <Radio.Group label="Action" value={action} onChange={changeAction}>
          <Stack gap={6} mt={4}>
            {actions
              .filter((item) => !item.hidden)
              .map((item) => (
                <Radio
                  key={item.value}
                  value={item.value}
                  label={item.label}
                  disabled={running || item.disabled}
                />
              ))}
          </Stack>
        </Radio.Group>
        <Fieldset legend="Destination">
          <Group align="flex-end" wrap="nowrap">
            <TextInput
              flex={1}
              label={destinationLabel}
              value={needsDestination ? destination : ""}
              disabled={running || !needsDestination}
              onChange={(event) => setDestination(event.currentTarget.value)}
            />
            <Button
              variant="default"
              disabled={running || !needsDestination}
              onClick={() => void browse()}
            >
              Browse…
            </Button>
          </Group>
        </Fieldset>
        <Stack gap={4}>
          <Group justify="space-between" wrap="nowrap">
            <Text size="sm" c="dimmed">
              {desktop
                ? "Installed and embedded fonts are searched. You can also add files."
                : "This platform cannot read installed fonts, so add the font files. Embedded fonts are searched too."}
            </Text>
            <Button
              variant="light"
              size="compact-sm"
              style={{ flexShrink: 0 }}
              disabled={running}
              onClick={() => void addFiles()}
            >
              Add font files
            </Button>
          </Group>
          {added.map((file) => (
            <Group key={file.name} justify="space-between" wrap="nowrap">
              <Text size="sm">{file.name}</Text>
              <CloseButton
                size="sm"
                aria-label={`Remove added ${file.name}`}
                disabled={running}
                onClick={() =>
                  setAdded((current) => current.filter((old) => old !== file))
                }
              />
            </Group>
          ))}
        </Stack>
        {action === "embed" && (
          <Stack gap={4}>
            <Text size="sm" c="dimmed">
              Only embed fonts whose licenses allow redistribution.
            </Text>
            {embedded.map((font) => (
              <Group key={font.fileName} justify="space-between" wrap="nowrap">
                <Text size="sm" c={font.error ? "red" : undefined}>
                  {font.fileName}
                  {font.error && `: ${font.error}`}
                </Text>
                <CloseButton
                  size="sm"
                  aria-label={`Remove embedded ${font.fileName}`}
                  disabled={running}
                  onClick={() =>
                    setScript((current) =>
                      removeEmbeddedFont(current, font.fileName),
                    )
                  }
                />
              </Group>
            ))}
          </Stack>
        )}
        <Fieldset legend="Log">
          <ScrollArea h={200} viewportRef={logRef}>
            <Text
              role="log"
              component="pre"
              size="xs"
              m={0}
              ff="monospace"
              style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}
            >
              {log.map((entry, index) => (
                <Text key={index} span inherit c={LOG_COLORS[entry.color]}>
                  {entry.text}
                </Text>
              ))}
            </Text>
          </ScrollArea>
        </Fieldset>
      </DialogContent>
      <DialogFooter>
        <Button variant="subtle" mr="auto" onClick={help}>
          Help
        </Button>
        <Button
          variant="default"
          disabled={running}
          onClick={() => setDialog(null)}
        >
          Close
        </Button>
        <Button loading={running} onClick={() => void start()}>
          Start!
        </Button>
      </DialogFooter>
    </DialogLayout>
  );
};
