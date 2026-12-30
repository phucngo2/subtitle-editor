import { Code, Table, Text } from "@mantine/core";
import {
  DRAWING_COMMANDS,
  HELP,
  TEXT_ESCAPES,
} from "@/modules/ass/utils/tagHelp";
import { SettingsCard } from "./SettingsCard";

const SyntaxTable = ({ rows }: { rows: Record<string, string> }) => (
  <Table>
    <Table.Tbody>
      {Object.entries(rows).map(([syntax, description]) => (
        <Table.Tr key={syntax}>
          <Table.Td w="30%">
            <Code>{syntax}</Code>
          </Table.Td>
          <Table.Td>
            <Text size="sm">{description}</Text>
          </Table.Td>
        </Table.Tr>
      ))}
    </Table.Tbody>
  </Table>
);

/** Read-only reference of the ASS syntax the editor understands, matching the suggestion list. */
export const AssSyntaxSettings = () => (
  <>
    <SettingsCard
      title="Line break escapes"
      description="Typed in subtitle text, outside { }."
    >
      <SyntaxTable
        rows={Object.fromEntries(
          Object.entries(TEXT_ESCAPES).map(([name, text]) => [
            `\\${name}`,
            text,
          ]),
        )}
      />
    </SettingsCard>
    <SettingsCard
      title="Override tags"
      description="Typed inside { }, for example {\pos(320,240)}."
    >
      <SyntaxTable
        rows={Object.fromEntries(
          Object.entries(HELP).map(([name, text]) => [`\\${name}`, text]),
        )}
      />
    </SettingsCard>
    <SettingsCard
      title="Drawing commands"
      description="Used between {\p1} and {\p0}, for vector drawings."
    >
      <SyntaxTable rows={DRAWING_COMMANDS} />
    </SettingsCard>
  </>
);
