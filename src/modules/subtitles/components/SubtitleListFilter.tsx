import { Group, MultiSelect, Switch, Text, TextInput } from "@mantine/core";
import { useAtom } from "jotai";
import { Search, X } from "lucide-react";
import {
  EMPTY_LIST_FILTER,
  listFilterAtom,
} from "@/modules/subtitles/state/subtitleList";
import type { SubtitleItem } from "@/modules/ass/utils/types";
import {
  filterSubtitles,
  isFilterActive,
} from "@/modules/subtitles/utils/subtitles";
import { IconButton } from "@/components/IconButton";

type SubtitleListFilterProps = {
  events: SubtitleItem[];
  styleNames: string[];
};

/** Search box, style picker and comment toggle that narrow the rows in the subtitle list. */
export const SubtitleListFilter = ({
  events,
  styleNames,
}: SubtitleListFilterProps) => {
  const [filter, setFilter] = useAtom(listFilterAtom);
  const active = isFilterActive(filter);
  const shown = active ? filterSubtitles(events, filter).length : events.length;

  return (
    <Group className="subtitle-list-filter" gap="xs" wrap="wrap">
      <TextInput
        className="subtitle-list-filter-query"
        aria-label="Filter subtitles"
        placeholder="Filter by text, actor or effect"
        leftSection={<Search size={16} aria-hidden="true" />}
        value={filter.query}
        onChange={(e) => setFilter({ ...filter, query: e.currentTarget.value })}
      />
      <MultiSelect
        className="subtitle-list-filter-styles"
        aria-label="Filter by style"
        placeholder={filter.styles.length ? undefined : "All styles"}
        data={styleNames}
        value={filter.styles}
        clearable
        onChange={(styles) => setFilter({ ...filter, styles })}
      />
      <Switch
        label="Hide comments"
        checked={filter.hideComments}
        onChange={(e) =>
          setFilter({ ...filter, hideComments: e.currentTarget.checked })
        }
      />
      {active && (
        <>
          <Text size="sm" c="dimmed">
            {shown.toLocaleString()} of {events.length.toLocaleString()}
          </Text>
          <IconButton
            label="Clear filter"
            icon={X}
            onClick={() => setFilter(EMPTY_LIST_FILTER)}
          />
        </>
      )}
    </Group>
  );
};
