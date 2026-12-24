import { Button, FileButton, Text, type ButtonProps } from "@mantine/core";
import { useAtomValue, useSetAtom } from "jotai";
import { FileDown, FileUp, Save } from "lucide-react";
import { useSaveDocument } from "../hooks/useSaveDocument";
import { importScriptAtom, isDirtyAtom } from "../state/script";
import { parseAss } from "../utils/ass/ass";

type AssFileActionsProps = {
  onStatus: (message: string) => void;
  size?: ButtonProps["size"];
};

export const AssFileActions = ({ onStatus, size }: AssFileActionsProps) => {
  const isDirty = useAtomValue(isDirtyAtom);
  const importScript = useSetAtom(importScriptAtom);
  const { save, saveAs } = useSaveDocument(onStatus);
  const handleImport = async (file: File | null) => {
    if (!file) return;
    try {
      const parsed = parseAss(await file.text());
      importScript(parsed);
      onStatus(`Imported ${file.name} (${parsed.events.length} subtitles)`);
    } catch (error) {
      onStatus(`Import failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  };
  return (
    <>
      <FileButton onChange={handleImport} accept=".ass">
        {(props) => <Button {...props} size={size} variant="default" leftSection={<FileUp size={16} aria-hidden="true" />}>Import .ass</Button>}
      </FileButton>
      <Button size={size} variant="default" leftSection={<FileDown size={16} aria-hidden="true" />} onClick={() => void saveAs()}>
        Save As
      </Button>
      <Button size={size} variant={isDirty ? "filled" : "default"} leftSection={<Save size={16} aria-hidden="true" />} onClick={() => void save()}>
        Save
      </Button>
      {isDirty && <Text size="sm" c="yellow.7" fw={500}>Unsaved changes</Text>}
    </>
  );
};

