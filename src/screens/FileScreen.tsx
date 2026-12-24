import { Button, FileButton, Group, Stack, Text, Title } from "@mantine/core";
import { useAtom } from "jotai";
import { useState } from "react";
import { parseAss, serializeAss } from "../utils/ass/ass";
import { scriptAtom } from "../state/script";

export const FileScreen = () => {
  const [script, setScript] = useAtom(scriptAtom);
  const [status, setStatus] = useState<string | null>(null);

  const handleImport = async (file: File | null) => {
    if (!file) return;
    try {
      const parsed = parseAss(await file.text());
      setScript(parsed);
      setStatus(`Imported ${file.name} (${parsed.events.length} subtitles)`);
    } catch (error) {
      setStatus(`Import failed: ${error instanceof Error ? error.message : String(error)}`);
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
    setStatus(`Exported ${script.events.length} subtitles`);
  };

  return (
    <Stack className="screen" p="lg" gap="md">
      <Title order={2}>File</Title>
      <Text c="dimmed">{script.events.length} subtitles loaded</Text>
      <Group>
        <FileButton onChange={handleImport} accept=".ass">
          {(props) => <Button {...props}>Import .ass</Button>}
        </FileButton>
        <Button variant="default" onClick={handleExport}>
          Export .ass
        </Button>
      </Group>
      {status && <Text size="sm">{status}</Text>}
    </Stack>
  );
};
