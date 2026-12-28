import { Button, Group, Modal, Stack, Text } from "@mantine/core";
import { useSetAtom, useStore } from "jotai";
import { useState } from "react";
import { importScriptAtom, scriptAtom } from "@/modules/ass/state/script";
import { serializeAss } from "@/modules/ass/utils/ass";
import { clearAutosave, readAutosave } from "@/modules/ass/utils/autosave";
import type { AutosaveRecord } from "@/modules/ass/utils/autosave";

/** Offers to restore an autosave left behind by a crash or a closed tab. It is checked once, on startup. */
export const AutosaveRecovery = () => {
  const store = useStore();
  const importScript = useSetAtom(importScriptAtom);
  const [record, setRecord] = useState<AutosaveRecord | null>(() => {
    const found = readAutosave();
    if (!found) return null;
    const current = serializeAss(store.get(scriptAtom));
    if (serializeAss(found.script) === current) {
      clearAutosave();
      return null;
    }
    return found;
  });

  const close = () => setRecord(null);

  const restore = () => {
    if (record) importScript(record.script);
    clearAutosave();
    close();
  };

  const discard = () => {
    clearAutosave();
    close();
  };

  return (
    <Modal
      opened={record !== null}
      onClose={discard}
      title="Recover unsaved work?"
      size="sm"
      centered
    >
      <Stack gap="md">
        <Text size="sm">
          An autosave from{" "}
          {record ? new Date(record.savedAt).toLocaleString() : ""} was found.
          Restore it to continue where you left off, or discard it.
        </Text>
        <Group justify="flex-end" gap="xs">
          <Button variant="default" onClick={discard}>
            Discard
          </Button>
          <Button onClick={restore}>Restore</Button>
        </Group>
      </Stack>
    </Modal>
  );
};
