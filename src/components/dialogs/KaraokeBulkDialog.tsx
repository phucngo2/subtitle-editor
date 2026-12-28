import { Button, SegmentedControl, Text } from "@mantine/core";
import { useAtomValue, useSetAtom } from "jotai";
import { useState } from "react";
import { editScriptAtom, scriptAtom } from "../../state/script";
import { dialogAtom, selectedIdsAtom } from "../../state/ui";
import type { SubtitleItem } from "../../utils/ass/types";
import {
  createKaraoke,
  serializeKaraoke,
  stripKaraoke,
  visibleText,
  type SplitMode,
} from "../../utils/editor/karaoke";
import { notify } from "../../utils/notify";
import { DialogContent, DialogFooter, DialogLayout } from "./DialogLayout";
import { ScopeField, useScope } from "./ScopeField";

type Mode = SplitMode | "remove";

const MODES: { value: Mode; label: string; description: string }[] = [
  {
    value: "words",
    label: "Words",
    description:
      "One syllable per word, timed by word length. Languages without spaces, such as Japanese, split with the browser's word segmenter.",
  },
  {
    value: "romaji",
    label: "Syllables",
    description:
      "Romanized Japanese morae (ka, n, chi), timed equally. Other scripts split per character.",
  },
  {
    value: "characters",
    label: "Characters",
    description: "One syllable per character, timed equally.",
  },
  {
    value: "remove",
    label: "Remove",
    description:
      "Removes \\k tags and inline-fx, keeping the text and other tags.",
  },
];

/** The new text for a line, or null when the line is left alone. */
const karaokeText = (event: SubtitleItem, mode: Mode): string | null => {
  // Comments hold templates and karaoke kept for re-applying, so they are never rewritten.
  if (event.comment) return null;
  if (mode === "remove") return stripKaraoke(event.text);
  const plain = stripKaraoke(event.text);
  if (visibleText(plain).trim() === "") return null;
  return serializeKaraoke(
    createKaraoke(plain, mode, event.end - event.start, mode === "words"),
  );
};

/** Splits or removes karaoke on many lines at once. Existing \k timing is replaced. */
export const KaraokeBulkDialog = () => {
  const { events } = useAtomValue(scriptAtom);
  const editScript = useSetAtom(editScriptAtom);
  const selectedIds = useAtomValue(selectedIdsAtom);
  const setDialog = useSetAtom(dialogAtom);
  const scope = useScope(events, selectedIds);
  const [mode, setMode] = useState<Mode>("words");

  const changes = new Map<string, string>();
  for (const event of events) {
    if (!scope.ids.has(event.id)) continue;
    const text = karaokeText(event, mode);
    if (text !== null && text !== event.text) changes.set(event.id, text);
  }

  const apply = () => {
    editScript((s) => ({
      ...s,
      events: s.events.map((event) => {
        const text = changes.get(event.id);
        return text === undefined ? event : { ...event, text };
      }),
    }));
    notify(
      mode === "remove"
        ? `Removed karaoke from ${changes.size} line(s).`
        : `Split ${changes.size} line(s) into syllables.`,
    );
    setDialog(null);
  };

  return (
    <DialogLayout>
      <DialogContent>
        <SegmentedControl
          fullWidth
          value={mode}
          onChange={(value) => setMode(value as Mode)}
          data={MODES.map(({ value, label }) => ({ value, label }))}
          data-autofocus
        />
        <Text size="sm" c="dimmed">
          {MODES.find((item) => item.value === mode)?.description}
          {mode !== "remove" &&
            " Existing \\k timing on these lines is replaced."}
        </Text>
        <ScopeField {...scope} />
        <Text size="sm" c="dimmed">
          {changes.size} line(s) will change. Comment lines are skipped.
        </Text>
      </DialogContent>
      <DialogFooter>
        <Button variant="default" onClick={() => setDialog(null)}>
          Cancel
        </Button>
        <Button onClick={apply} disabled={changes.size === 0}>
          Apply
        </Button>
      </DialogFooter>
    </DialogLayout>
  );
};
