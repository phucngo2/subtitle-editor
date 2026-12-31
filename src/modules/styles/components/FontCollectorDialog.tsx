import { Badge, Button, Group, Table, Text } from "@mantine/core";
import { useAtomValue, useSetAtom } from "jotai";
import { useMemo, useState } from "react";
import { scriptAtom } from "@/modules/ass/state/script";
import { dialogAtom } from "@/state/ui";
import { pickFile } from "@/modules/ass/utils/pickFile";
import { collectScriptFonts } from "@/modules/styles/utils/fonts";
import {
  embedFont,
  listEmbeddedFonts,
  removeEmbeddedFont,
} from "@/modules/styles/utils/embeddedFonts";
import { notify } from "@/helpers/notify";
import { isDesktopApp } from "@/modules/app/utils/quit";
import { fontNamesMatch, readFontNames } from "../utils/fontMetadata";
import {
  scanSystemFonts,
  readSystemFont,
  type SystemFont,
} from "../utils/systemFonts";
import {
  DialogContent,
  DialogFooter,
  DialogLayout,
} from "@/components/DialogLayout";

const FONT_ACCEPT = ".ttf,.otf,.ttc,.otc";
export const FontCollectorDialog = () => {
  const script = useAtomValue(scriptAtom);
  const setScript = useSetAtom(scriptAtom);
  const setDialog = useSetAtom(dialogAtom);
  const fonts = useMemo(() => collectScriptFonts(script), [script]);
  const embedded = useMemo(() => listEmbeddedFonts(script), [script]);
  const [installed, setInstalled] = useState<SystemFont[] | null>(null);
  const [busy, setBusy] = useState(false);
  const desktop = isDesktopApp();

  const scan = async () => {
    setBusy(true);
    try {
      setInstalled(await scanSystemFonts());
    } catch (error) {
      notify(`Could not scan installed fonts: ${String(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const embedFor = async (family: string) => {
    setBusy(true);
    try {
      const file = await pickFile(FONT_ACCEPT);
      if (!file) return;
      const extension = file.name
        .slice(file.name.lastIndexOf("."))
        .toLowerCase();
      if (!FONT_ACCEPT.split(",").includes(extension))
        throw new Error("Choose a .ttf, .otf, .ttc or .otc font file.");
      const bytes = new Uint8Array(await file.arrayBuffer());
      const names = readFontNames(bytes);
      if (!fontNamesMatch(names, family))
        throw new Error(
          `This file contains ${names.join(", ")}, not ${family}.`,
        );
      setScript((current) => embedFont(current, file.name, bytes));
      notify(`Embedded ${family}`);
    } catch (error) {
      notify(`Could not embed font: ${String(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const collectInstalled = async (family: string, matches: SystemFont[]) => {
    setBusy(true);
    try {
      const files = await Promise.all(
        matches.map(async (font) => {
          const bytes = await readSystemFont(font.id);
          if (!fontNamesMatch(readFontNames(bytes), family))
            throw new Error(
              `${font.fileName} no longer contains ${family}. Scan again.`,
            );
          return { fileName: font.fileName, bytes };
        }),
      );
      setScript((current) =>
        files.reduce(
          (script, file) => embedFont(script, file.fileName, file.bytes),
          current,
        ),
      );
      notify(`Embedded ${files.length} installed font file(s) for ${family}.`);
    } catch (error) {
      notify(`Could not collect installed fonts: ${String(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const remove = (fileName: string) =>
    setScript((current) => removeEmbeddedFont(current, fileName));

  return (
    <DialogLayout>
      <DialogContent>
        <Text size="sm" c="dimmed">
          Embedded fonts are saved in the [Fonts] section of the .ass file. Font
          matching uses family names inside the font files, not their file
          names. Only embed fonts whose licenses allow redistribution.
        </Text>
        {desktop && (
          <Group>
            <Button variant="light" loading={busy} onClick={() => void scan()}>
              Scan installed fonts
            </Button>
            {installed && (
              <Text size="sm">
                {installed.length} installed font file(s) found.
              </Text>
            )}
          </Group>
        )}
        {fonts.length === 0 ? (
          <Text size="sm">This script uses no fonts.</Text>
        ) : (
          <Table striped highlightOnHover verticalSpacing="xs">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Font</Table.Th>
                <Table.Th>Status</Table.Th>
                <Table.Th />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {fonts.map((font) => {
                const isEmbedded = embedded.some((entry) =>
                  fontNamesMatch(entry.names, font.name),
                );
                const matches =
                  installed?.filter((entry) =>
                    fontNamesMatch(entry.families, font.name),
                  ) ?? [];
                return (
                  <Table.Tr key={font.name}>
                    <Table.Td>
                      <Text size="sm">{font.name}</Text>
                    </Table.Td>
                    <Table.Td>
                      <Badge
                        variant="light"
                        color={isEmbedded ? "green" : "red"}
                      >
                        {isEmbedded ? "Embedded" : "Not embedded"}
                      </Badge>
                    </Table.Td>
                    <Table.Td>
                      <Button
                        disabled={busy}
                        size="compact-sm"
                        variant="subtle"
                        onClick={() => void embedFor(font.name)}
                      >
                        {isEmbedded ? "Add file" : "Embed file"}
                      </Button>
                      {desktop && installed && (
                        <Button
                          size="compact-sm"
                          variant="subtle"
                          disabled={busy || matches.length === 0}
                          onClick={() =>
                            void collectInstalled(font.name, matches)
                          }
                        >
                          {matches.length > 0
                            ? `Collect installed (${matches.length})`
                            : "Not installed"}
                        </Button>
                      )}
                    </Table.Td>
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </Table>
        )}
        {embedded.length > 0 && (
          <>
            <Text size="sm" fw={500}>
              Embedded in this script
            </Text>
            <Table striped verticalSpacing="xs">
              <Table.Tbody>
                {embedded.map((font) => (
                  <Table.Tr key={font.fileName}>
                    <Table.Td>
                      <Text size="sm">{font.fileName}</Text>
                      {font.error && (
                        <Text size="xs" c="red">
                          {font.error}
                        </Text>
                      )}
                    </Table.Td>
                    <Table.Td>
                      <Button
                        disabled={busy}
                        size="compact-sm"
                        variant="subtle"
                        color="red"
                        onClick={() => remove(font.fileName)}
                      >
                        Remove
                      </Button>
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </>
        )}
      </DialogContent>
      <DialogFooter>
        <Button disabled={busy} onClick={() => setDialog(null)}>
          Close
        </Button>
      </DialogFooter>
    </DialogLayout>
  );
};
