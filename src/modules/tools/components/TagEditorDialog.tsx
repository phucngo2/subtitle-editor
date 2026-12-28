import {
  ActionIcon,
  Button,
  Group,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { X } from "lucide-react";
import { useMemo, useState } from "react";
import { scriptAtom } from "@/modules/ass/state/script";
import { dialogAtom, selectedIdsAtom } from "@/state/ui";
import {
  addOverrideTag,
  listOverrideTags,
  overrideTagName,
  removeOverrideTag,
} from "@/modules/tools/utils/tags";
import {
  DialogContent,
  DialogFooter,
  DialogLayout,
} from "@/components/DialogLayout";
import { TAG_PRESETS } from "@/config/dialogs";

/** Adds, edits and removes override tags on the selected subtitles. */
export const TagEditorDialog = () => {
  const [script, setScript] = useAtom(scriptAtom);
  const selectedIds = useAtomValue(selectedIdsAtom);
  const setDialog = useSetAtom(dialogAtom);
  const [tagInput, setTagInput] = useState("");
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const canEdit = selectedSet.size > 0;

  const selectedEvents = script.events.filter((event) =>
    selectedSet.has(event.id),
  );

  /** Tags in use across the selection, one entry per tag name with how many lines use it. */
  const inUse = useMemo(() => {
    const counts = new Map<string, { tag: string; lines: number }>();
    for (const event of selectedEvents) {
      const names = new Set<string>();
      for (const tag of listOverrideTags(event.text)) {
        const name = overrideTagName(tag);
        if (names.has(name)) continue;
        names.add(name);
        const entry = counts.get(name);
        if (entry) entry.lines += 1;
        else counts.set(name, { tag, lines: 1 });
      }
    }
    return [...counts.entries()];
  }, [selectedEvents]);

  const mapSelection = (transform: (text: string) => string) => {
    setScript((s) => ({
      ...s,
      events: s.events.map((event) =>
        selectedSet.has(event.id)
          ? { ...event, text: transform(event.text) }
          : event,
      ),
    }));
  };

  const addTag = (tag: string) => {
    const normalized = tag.trim();
    if (!normalized.startsWith("\\")) return;
    mapSelection((text) => addOverrideTag(text, normalized));
  };

  const removeName = (name: string) =>
    mapSelection((text) => removeOverrideTag(text, name));

  const tagInputValid = tagInput.trim().startsWith("\\");

  return (
    <DialogLayout>
      <DialogContent>
        <Stack gap="xs">
          <Text fw={500}>Add tag</Text>
          <Group gap="xs">
            {TAG_PRESETS.map((preset) => (
              <Button
                key={preset.tag}
                variant="light"
                size="xs"
                disabled={!canEdit}
                onClick={() => addTag(preset.tag)}
              >
                {preset.label}
              </Button>
            ))}
          </Group>
          <Group gap="xs" wrap="nowrap" align="flex-start">
            <TextInput
              style={{ flex: 1 }}
              aria-label="Override tag"
              placeholder="\pos(960,540)"
              value={tagInput}
              onChange={(event) => setTagInput(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && tagInputValid && canEdit) {
                  addTag(tagInput);
                  setTagInput("");
                }
              }}
            />
            <Button
              variant="default"
              disabled={!tagInputValid || !canEdit}
              onClick={() => {
                addTag(tagInput);
                setTagInput("");
              }}
            >
              Add
            </Button>
          </Group>
        </Stack>
        <Stack gap="xs">
          <Text fw={500}>Tags in selection</Text>
          <Text size="xs" c="dimmed">
            Removing a tag removes all matching top-level tags in the selection,
            but leaves tags inside transforms unchanged.
          </Text>
          {!canEdit && (
            <Text size="sm" c="dimmed">
              Select subtitles to see their tags.
            </Text>
          )}
          {canEdit && inUse.length === 0 && (
            <Text size="sm" c="dimmed">
              No override tags in the selected subtitles.
            </Text>
          )}
          {inUse.map(([name, { tag, lines }]) => (
            <Group key={name} justify="space-between" wrap="nowrap">
              <Text size="sm" ff="monospace">
                {tag}{" "}
                <Text span size="xs" c="dimmed">
                  {lines} line(s)
                </Text>
              </Text>
              <ActionIcon
                variant="subtle"
                color="red"
                aria-label={`Remove all ${name} tags`}
                onClick={() => removeName(name)}
              >
                <X size={16} aria-hidden="true" />
              </ActionIcon>
            </Group>
          ))}
        </Stack>
      </DialogContent>
      <DialogFooter>
        <Button variant="default" onClick={() => setDialog(null)}>
          Done
        </Button>
      </DialogFooter>
    </DialogLayout>
  );
};
