import { Checkbox, Group } from "@mantine/core";
import { useAtom } from "jotai";
import {
  LIST_COLUMN_OPTIONS,
  listColumnsAtom,
  type ListColumn,
} from "../../../state/subtitleList";
import { SettingsGroup } from "./SettingsGroup";

export const ListColumnSettings = () => {
  const [columns, setColumns] = useAtom(listColumnsAtom);

  return (
    <SettingsGroup
      title="Subtitle list columns"
      description="Choose the extra columns shown in the subtitle list. Number, times, style and text are always shown."
    >
      <Checkbox.Group
        aria-label="Subtitle list columns"
        value={columns}
        onChange={(value) => setColumns(value as ListColumn[])}
      >
        <Group gap="md" mt={4}>
          {LIST_COLUMN_OPTIONS.map((option) => (
            <Checkbox
              key={option.value}
              value={option.value}
              label={option.label}
            />
          ))}
        </Group>
      </Checkbox.Group>
    </SettingsGroup>
  );
};
