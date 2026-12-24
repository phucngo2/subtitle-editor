import { Button, FileButton, type ButtonProps } from "@mantine/core";
import { useAtom, useSetAtom } from "jotai";
import { FileDown, FileUp } from "lucide-react";
import { importScriptAtom, scriptAtom } from "../state/script";
import { parseAss, serializeAss } from "../utils/ass/ass";

type AssFileActionsProps = {
  onStatus: (message: string) => void;
  size?: ButtonProps["size"];
};

export const AssFileActions = ({ onStatus, size }: AssFileActionsProps) => {
  const [script] = useAtom(scriptAtom);
  const importScript = useSetAtom(importScriptAtom);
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
  const handleExport = () => {
    const blob = new Blob([serializeAss(script)], { type: "text/x-ass" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "subtitles.ass";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
    onStatus(`Exported ${script.events.length} subtitles`);
  };

  return (
    <>
      <FileButton onChange={handleImport} accept=".ass">
        {(props) => <Button {...props} size={size} variant="default" leftSection={<FileUp size={16} aria-hidden="true" />}>Import .ass</Button>}
      </FileButton>
      <Button size={size} variant="default" leftSection={<FileDown size={16} aria-hidden="true" />} onClick={handleExport}>
        Export .ass
      </Button>
    </>
  );
};
