import { Checkbox, Group, Stack, Switch } from "@mantine/core";
import { useAtom } from "jotai";
import {
  listColumnsAtom,
  showListFilterAtom,
} from "@/modules/subtitles/state/subtitleList";
import {
  LIST_COLUMN_OPTIONS,
  type ListColumn,
} from "@/modules/subtitles/config/subtitleList";
import { SettingsCard } from "./SettingsCard";
import { SettingsGroup } from "./SettingsGroup";

export const SubtitleListSettings = () => {
  const [columns, setColumns] = useAtom(listColumnsAtom);
  const [showFilter, setShowFilter] = useAtom(showListFilterAtom);

  return (
    <Stack gap="md">
      <SettingsCard title="Filter">
        <SettingsGroup
          title="Subtitle list filter"
          description="Shows the search, style and comment filter above the list. While hidden, every line is listed."
          action={
            <Switch
              aria-label="Subtitle list filter"
              checked={showFilter}
              onChange={(event) => setShowFilter(event.currentTarget.checked)}
            />
          }
        />
      </SettingsCard>
      <SettingsCard
        title="Columns"
        description="Number, times, style and text are always shown."
      >
        <Checkbox.Group
          aria-label="Subtitle list columns"
          value={columns}
          onChange={(value) => setColumns(value as ListColumn[])}
        >
          <Group gap="md">
            {LIST_COLUMN_OPTIONS.map((option) => (
              <Checkbox
                key={option.value}
                value={option.value}
                label={option.label}
              />
            ))}
          </Group>
        </Checkbox.Group>
      </SettingsCard>
    </Stack>
  );
};
