import { Badge, Button, Table, Text } from "@mantine/core";
import { useAtomValue, useSetAtom } from "jotai";
import { useMemo } from "react";
import { BUNDLED_FONT_FAMILIES } from "../../config/fonts";
import { scriptAtom } from "../../state/script";
import { dialogAtom, revealAtom, selectedIdsAtom } from "../../state/ui";
import { collectScriptFonts, createFontDetector } from "../../utils/fonts";
import { DialogContent, DialogFooter, DialogLayout } from "./DialogLayout";

type FontStatus = "bundled" | "installed" | "missing" | "unknown";

const STATUS: Record<FontStatus, { label: string; color: string }> = {
  bundled: { label: "Bundled", color: "green" },
  installed: { label: "Installed", color: "blue" },
  missing: { label: "Missing", color: "red" },
  unknown: { label: "Unknown", color: "gray" },
};

const BUNDLED = new Set(
  BUNDLED_FONT_FAMILIES.map((name) => name.toLowerCase()),
);

/**
 * Lists the fonts the script uses and whether they are available. Bundled fonts render in the
 * preview; installed fonts render in players on this device; missing fonts fall back everywhere.
 */
export const FontsCheckerDialog = () => {
  const script = useAtomValue(scriptAtom);
  const setDialog = useSetAtom(dialogAtom);
  const setSelectedIds = useSetAtom(selectedIdsAtom);
  const setReveal = useSetAtom(revealAtom);

  const rows = useMemo(() => {
    const isInstalled = createFontDetector();
    return collectScriptFonts(script).map((font) => {
      const installed = isInstalled(font.name);
      const status: FontStatus = BUNDLED.has(font.name.toLowerCase())
        ? "bundled"
        : installed === null
          ? "unknown"
          : installed
            ? "installed"
            : "missing";
      return { ...font, status };
    });
  }, [script]);

  const missing = rows.filter((row) => row.status === "missing").length;

  const selectLines = (ids: string[]) => {
    setSelectedIds(ids);
    if (ids[0]) setReveal({ id: ids[0] });
    setDialog(null);
  };

  return (
    <DialogLayout>
      <DialogContent>
        <Text size="sm" c="dimmed">
          The preview renders bundled fonts ({BUNDLED_FONT_FAMILIES.join(", ")})
          and draws other fonts with Noto Sans. Installed fonts still render in
          players on this device. Fonts missing here need to be installed or
          attached wherever the subtitles are played.
        </Text>
        {rows.length === 0 ? (
          <Text size="sm">This script uses no fonts.</Text>
        ) : (
          <>
            <Text size="sm" fw={500}>
              {rows.length} font(s) used
              {missing > 0 ? `, ${missing} missing` : ", none missing"}.
            </Text>
            <Table striped highlightOnHover verticalSpacing="xs">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Font</Table.Th>
                  <Table.Th>Used by</Table.Th>
                  <Table.Th>Status</Table.Th>
                  <Table.Th />
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {rows.map((row) => (
                  <Table.Tr key={row.name}>
                    <Table.Td>
                      <Text
                        size="sm"
                        style={{
                          fontFamily: `"${row.name}", var(--mantine-font-family)`,
                        }}
                      >
                        {row.name}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm" c="dimmed">
                        {row.styles.length > 0
                          ? `${row.styles.join(", ")} · `
                          : "Inline \\fn · "}
                        {row.lineIds.length} line(s)
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Badge variant="light" color={STATUS[row.status].color}>
                        {STATUS[row.status].label}
                      </Badge>
                    </Table.Td>
                    <Table.Td>
                      <Button
                        size="compact-sm"
                        variant="subtle"
                        disabled={row.lineIds.length === 0}
                        onClick={() => selectLines(row.lineIds)}
                      >
                        Select lines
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
        <Button onClick={() => setDialog(null)}>Close</Button>
      </DialogFooter>
    </DialogLayout>
  );
};
