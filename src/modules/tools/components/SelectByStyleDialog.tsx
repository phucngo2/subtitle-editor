import { Button, Select, Text } from "@mantine/core";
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

/** Selects every subtitle that uses the chosen style. Form state resets each time the modal opens. */
export const SelectByStyleDialog = () => {
  const script = useAtomValue(scriptAtom);
  const selectedIds = useAtomValue(selectedIdsAtom);
  const setSelectedIds = useSetAtom(selectedIdsAtom);
  const setDialog = useSetAtom(dialogAtom);
  const [style, setStyle] = useState<string | null>(null);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const event of script.events) {
      map.set(event.style, (map.get(event.style) ?? 0) + 1);
    }
    return map;
  }, [script.events]);

  const styleOptions = [...counts.keys()].sort().map((name) => ({
    value: name,
    label: `${name} (${counts.get(name)})`,
  }));

  const apply = () => {
    if (!style) return;
    const ids = script.events
      .filter((event) => event.style === style)
      .map((event) => event.id);
    setSelectedIds(ids);
    notify(`Selected ${ids.length} subtitle(s)`);
    setDialog(null);
  };

  return (
    <DialogLayout>
      <DialogContent>
        <Select
          label="Style"
          description="Replaces the current selection with every subtitle that uses this style."
          data={styleOptions}
          value={style}
          onChange={setStyle}
          placeholder={
            styleOptions.length ? "Choose a style" : "No styles in this script"
          }
          nothingFoundMessage="No matching style"
          searchable
          data-autofocus
        />
        <Text size="sm" c="dimmed">
          {selectedIds.length} subtitle(s) are currently selected.
        </Text>
      </DialogContent>
      <DialogFooter>
        <Button variant="default" onClick={() => setDialog(null)}>
          Cancel
        </Button>
        <Button onClick={apply} disabled={!style}>
          Select
        </Button>
      </DialogFooter>
    </DialogLayout>
  );
};
