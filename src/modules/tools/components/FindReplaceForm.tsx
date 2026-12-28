import { Button, Switch, Text, TextInput } from "@mantine/core";
import {
  DialogContent,
  DialogFooter,
  DialogLayout,
} from "@/components/DialogLayout";
import { useEffect, useState } from "react";
import { useSetAtom } from "jotai";
import { findHighlightAtom } from "@/modules/subtitles/state/findHighlight";
import {
  countMatches,
  findMatchingIds,
  findNextMatchId,
  replaceInSubtitles,
} from "@/modules/tools/utils/findReplace";
import type { SubtitleItem } from "@/modules/ass/utils/types";
import { ScopeField, useScope } from "@/components/ScopeField";

type FindReplaceFormProps = {
  events: SubtitleItem[];
  selectedIds: string[];
  activeId: string | null;
  onSelect: (id: string) => void;
  /** Receives the whole new list so every replacement is one undo step. */
  onReplace: (events: SubtitleItem[]) => void;
};

/** Form state lives here so it resets each time the modal opens. */
export const FindReplaceForm = ({
  events,
  selectedIds,
  activeId,
  onSelect,
  onReplace,
}: FindReplaceFormProps) => {
  const [query, setQuery] = useState("");
  const [replacement, setReplacement] = useState("");
  const [matchCase, setMatchCase] = useState(false);
  const scopeField = useScope(events, selectedIds);
  const [status, setStatus] = useState<string | null>(null);
  const setHighlight = useSetAtom(findHighlightAtom);

  useEffect(() => {
    setHighlight(query ? { query, matchCase } : null);
  }, [query, matchCase, setHighlight]);
  // The form unmounts when the dialog closes, which clears the highlight.
  useEffect(() => () => setHighlight(null), [setHighlight]);

  const scope = scopeField.ids;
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
    <DialogLayout>
      <DialogContent>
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
        <Switch
          label="Match case"
          checked={matchCase}
          onChange={(e) => setMatchCase(e.currentTarget.checked)}
        />
        <ScopeField {...scopeField} />
        <Text size="sm" c="dimmed">
          {status ??
            (query
              ? `${occurrences} match(es) in ${matchingIds.length} subtitle(s).`
              : "Type text to find.")}
        </Text>
      </DialogContent>
      <DialogFooter>
        <Button variant="default" onClick={findNext} disabled={!canAct}>
          Find next
        </Button>
        <Button variant="default" onClick={replaceCurrent} disabled={!canAct}>
          Replace
        </Button>
        <Button onClick={replaceAll} disabled={!canAct}>
          Replace all
        </Button>
      </DialogFooter>
    </DialogLayout>
  );
};
