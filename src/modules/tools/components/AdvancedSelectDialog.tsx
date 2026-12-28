import {
  Button,
  Group,
  NumberInput,
  SegmentedControl,
  Select,
  Stack,
  Switch,
  Text,
  TextInput,
} from "@mantine/core";
import { useAtomValue, useSetAtom } from "jotai";
import { useMemo, useState } from "react";
import { scriptAtom } from "@/modules/ass/state/script";
import { dialogAtom, selectedIdsAtom } from "@/state/ui";
import { notify } from "@/helpers/notify";
import {
  DialogContent,
  DialogFooter,
  DialogLayout,
} from "@/components/DialogLayout";
import { parseTimeInput } from "@/modules/timeline/utils/timeline";
import {
  DEFAULT_SELECTION_QUERY,
  combineSelection,
  getRegexError,
  selectByQuery,
  type SelectionCombine,
  type SelectionQuery,
} from "@/modules/tools/utils/selectionQuery";

/**
 * Selects subtitles by text (plain or regex), style, actor, effect, layer, and time range. The result replaces,
 * adds to, or narrows the current selection. Form state resets each time the modal opens.
 */
export const AdvancedSelectDialog = () => {
  const script = useAtomValue(scriptAtom);
  const selectedIds = useAtomValue(selectedIdsAtom);
  const setSelectedIds = useSetAtom(selectedIdsAtom);
  const setDialog = useSetAtom(dialogAtom);
  const [query, setQuery] = useState<SelectionQuery>(DEFAULT_SELECTION_QUERY);
  const [combine, setCombine] = useState<SelectionCombine>("replace");
  const [rangeFrom, setRangeFrom] = useState("");
  const [rangeTo, setRangeTo] = useState("");

  const styleOptions = useMemo(
    () =>
      [...new Set(script.events.map((event) => event.style))]
        .sort()
        .map((name) => ({ value: name, label: name })),
    [script.events],
  );

  const update = <K extends keyof SelectionQuery>(
    key: K,
    value: SelectionQuery[K],
  ) => setQuery((current) => ({ ...current, [key]: value }));

  const regexError = getRegexError(query.text, query.useRegex);

  const fromMs = rangeFrom ? parseTimeInput(rangeFrom) : null;
  const toMs = rangeTo ? parseTimeInput(rangeTo) : null;
  const rangeError =
    (rangeFrom && fromMs === null) || (rangeTo && toMs === null)
      ? "Use H:MM:SS.mmm"
      : fromMs !== null && toMs !== null && toMs <= fromMs
        ? "End must be after start"
        : null;
  const range =
    fromMs !== null && toMs !== null && !rangeError
      ? { start: fromMs, end: toMs }
      : null;
  const hasFilter =
    query.text !== "" ||
    query.style !== "" ||
    query.actor !== "" ||
    query.effect !== "" ||
    query.layer !== null ||
    range !== null;

  const apply = () => {
    if (!hasFilter || regexError || rangeError) return;
    const matched = selectByQuery(script.events, { ...query, range });
    const ids = combineSelection(script.events, selectedIds, matched, combine);
    setSelectedIds(ids);
    notify(`Selected ${ids.length} subtitle(s)`);
    setDialog(null);
  };

  return (
    <DialogLayout>
      <DialogContent>
        <Stack gap="sm">
          <TextInput
            label="Text"
            placeholder="Text to find"
            value={query.text}
            onChange={(event) => update("text", event.currentTarget.value)}
            error={regexError}
            data-autofocus
          />
          <Group gap="lg">
            <Switch
              label="Regular expression"
              checked={query.useRegex}
              onChange={(event) =>
                update("useRegex", event.currentTarget.checked)
              }
            />
            <Switch
              label="Match case"
              checked={query.matchCase}
              onChange={(event) =>
                update("matchCase", event.currentTarget.checked)
              }
            />
          </Group>
          <Select
            label="Style"
            data={styleOptions}
            value={query.style || null}
            onChange={(value) => update("style", value ?? "")}
            placeholder="Any style"
            clearable
            searchable
          />
          <Group grow>
            <TextInput
              label="Actor"
              placeholder="Any actor"
              value={query.actor}
              onChange={(event) => update("actor", event.currentTarget.value)}
            />
            <TextInput
              label="Effect"
              placeholder="Any effect"
              value={query.effect}
              onChange={(event) => update("effect", event.currentTarget.value)}
            />
          </Group>
          <NumberInput
            label="Layer"
            placeholder="Any layer"
            min={0}
            allowDecimal={false}
            value={query.layer ?? ""}
            onChange={(value) =>
              update("layer", typeof value === "number" ? value : null)
            }
          />
          <Group grow align="flex-start">
            <TextInput
              label="From"
              placeholder="0:00:00.000"
              value={rangeFrom}
              onChange={(event) => setRangeFrom(event.currentTarget.value)}
              error={rangeError}
            />
            <TextInput
              label="To"
              placeholder="0:00:00.000"
              value={rangeTo}
              onChange={(event) => setRangeTo(event.currentTarget.value)}
            />
          </Group>
          <Text size="xs" c="dimmed">
            A time range keeps subtitles that overlap it, not only those inside
            it.
          </Text>
          <Switch
            label="Include comments"
            checked={query.includeComments}
            onChange={(event) =>
              update("includeComments", event.currentTarget.checked)
            }
          />
          <SegmentedControl
            fullWidth
            value={combine}
            onChange={(value) => setCombine(value as SelectionCombine)}
            data={[
              { value: "replace", label: "Replace" },
              { value: "add", label: "Add" },
              { value: "narrow", label: "Narrow" },
            ]}
          />
          <Text size="sm" c="dimmed">
            {selectedIds.length} subtitle(s) are currently selected.
          </Text>
        </Stack>
      </DialogContent>
      <DialogFooter>
        <Button variant="default" onClick={() => setDialog(null)}>
          Cancel
        </Button>
        <Button
          onClick={apply}
          disabled={!hasFilter || Boolean(regexError) || Boolean(rangeError)}
        >
          Select
        </Button>
      </DialogFooter>
    </DialogLayout>
  );
};
