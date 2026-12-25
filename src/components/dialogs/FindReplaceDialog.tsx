import {
  Button,
  Checkbox,
  Group,
  SegmentedControl,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { useAtom, useSetAtom } from "jotai";
import { useState } from "react";
import { scriptAtom } from "../../state/script";
import { revealAtom, selectedIdsAtom } from "../../state/ui";
import {
  countMatches,
  findMatchingIds,
  findNextMatchId,
  replaceInSubtitles,
} from "../../utils/editor/findReplace";
import type { SubtitleItem } from "../../utils/ass/types";

type FindReplaceFormProps = {
  events: SubtitleItem[];
  selectedIds: string[];
  activeId: string | null;
  onSelect: (id: string) => void;
  /** Receives the whole new list so every replacement is one undo step. */
  onReplace: (events: SubtitleItem[]) => void;
};

/** Form state lives here so it resets each time the modal opens. */
const FindReplaceForm = ({
  events,
  selectedIds,
  activeId,
  onSelect,
  onReplace,
}: FindReplaceFormProps) => {
  const [query, setQuery] = useState("");
  const [replacement, setReplacement] = useState("");
  const [matchCase, setMatchCase] = useState(false);
  // The scope is fixed to the selection at open, because finding a match changes the selection.
  const [selectionScope] = useState(() => new Set(selectedIds));
  const [scopeMode, setScopeMode] = useState<"all" | "selected">(
    selectedIds.length > 0 ? "selected" : "all",
  );
  const [status, setStatus] = useState<string | null>(null);

  const scope = scopeMode === "selected" ? selectionScope : null;
  const matchingIds = findMatchingIds(events, query, matchCase, scope);
  const occurrences = events
    .filter((event) => matchingIds.includes(event.id))
    .reduce(
      (sum, event) => sum + countMatches(event.text, query, matchCase),
      0,
    );

  const findNext = () => {
    const id = findNextMatchId(events, query, matchCase, scope, activeId);
    // Find next is disabled without matches, and a match always wraps back to the same one, so id is set here.
    if (id) onSelect(id);
    setStatus(null);
  };

  const replaceCurrent = () => {
    if (!activeId) return findNext();
    const result = replaceInSubtitles(
      events,
      query,
      replacement,
      matchCase,
      new Set([activeId]),
    );
    if (result.count === 0) return findNext();
    onReplace(result.events);
    const next = findNextMatchId(
      result.events,
      query,
      matchCase,
      scope,
      activeId,
    );
    if (next) onSelect(next);
    setStatus(null);
  };

  const replaceAll = () => {
    const result = replaceInSubtitles(
      events,
      query,
      replacement,
      matchCase,
      scope,
    );
    if (result.count > 0) onReplace(result.events);
    setStatus(`Replaced ${result.count} occurrence(s).`);
  };

  const canAct = query.length > 0 && matchingIds.length > 0;

  return (
    <Stack gap="md" className="dialog-content">
      <TextInput
        label="Find"
        value={query}
        onChange={(e) => {
          setQuery(e.currentTarget.value);
          setStatus(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && canAct) findNext();
        }}
        data-autofocus
      />
      <TextInput
        label="Replace with"
        value={replacement}
        onChange={(e) => setReplacement(e.currentTarget.value)}
      />
      <Group justify="space-between" align="center" wrap="wrap">
        <Checkbox
          label="Match case"
          checked={matchCase}
          onChange={(e) => setMatchCase(e.currentTarget.checked)}
        />
        <SegmentedControl
          size="xs"
          value={scopeMode}
          onChange={(value) => setScopeMode(value as "all" | "selected")}
          data={[
            { value: "all", label: "All subtitles" },
            {
              value: "selected",
              label: "Selected",
              disabled: selectionScope.size === 0,
            },
          ]}
        />
      </Group>
      <Text size="sm" c="dimmed">
        {status ??
          (query
            ? `${occurrences} match(es) in ${matchingIds.length} subtitle(s).`
            : "Type text to find.")}
      </Text>
      <Group justify="flex-end" gap="xs">
        <Button variant="default" onClick={findNext} disabled={!canAct}>
          Find next
        </Button>
        <Button variant="default" onClick={replaceCurrent} disabled={!canAct}>
          Replace
        </Button>
        <Button onClick={replaceAll} disabled={!canAct}>
          Replace all
        </Button>
      </Group>
    </Stack>
  );
};

export const FindReplaceDialog = () => {
  const [script, setScript] = useAtom(scriptAtom);
  const [selectedIds, setSelectedIds] = useAtom(selectedIdsAtom);
  const setReveal = useSetAtom(revealAtom);
  const activeId = selectedIds[selectedIds.length - 1] ?? null;
  return (
    <FindReplaceForm
      events={script.events}
      selectedIds={selectedIds}
      activeId={activeId}
      onSelect={(id) => {
        setSelectedIds([id]);
        setReveal({ id });
      }}
      onReplace={(events) => setScript((s) => ({ ...s, events }))}
    />
  );
};
