import { Button, SegmentedControl, Text } from "@mantine/core";
import { useAtomValue, useSetAtom } from "jotai";
import { useState } from "react";
import { editScriptAtom, scriptAtom } from "@/modules/ass/state/script";
import { dialogAtom, selectedIdsAtom } from "@/state/ui";
import type { SubtitleItem } from "@/modules/ass/utils/types";
import {
  createKaraoke,
  serializeKaraoke,
  stripKaraoke,
  visibleText,
} from "@/modules/karaoke/utils/karaoke";
import { notify } from "@/helpers/notify";
import {
  DialogContent,
  DialogFooter,
  DialogLayout,
} from "@/components/DialogLayout";
import { ScopeField, useScope } from "@/components/ScopeField";
import {
  KARAOKE_BULK_MODES,
  type KaraokeBulkMode,
} from "@/modules/karaoke/config/karaoke";

/** The new text for a line, or null when the line is left alone. */
const karaokeText = (
  event: SubtitleItem,
  mode: KaraokeBulkMode,
): string | null => {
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
  const [mode, setMode] = useState<KaraokeBulkMode>("words");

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
          onChange={(value) => setMode(value as KaraokeBulkMode)}
          data={KARAOKE_BULK_MODES.map(({ value, label }) => ({
            value,
            label,
          }))}
          data-autofocus
        />
        <Text size="sm" c="dimmed">
          {KARAOKE_BULK_MODES.find((item) => item.value === mode)?.description}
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
