import { Group, Stack, Text, Title } from "@mantine/core";
import { useAtomValue } from "jotai";
import { useState } from "react";
import { AssFileActions } from "../components/AssFileActions";
import { scriptAtom } from "../state/script";

export const FileScreen = () => {
  const script = useAtomValue(scriptAtom);
  const [status, setStatus] = useState<string | null>(null);

  return (
    <Stack className="screen" p="lg" gap="md">
      <Title order={2}>File</Title>
      <Text c="dimmed">{script.events.length} subtitles loaded</Text>
      <Group>
        <AssFileActions onStatus={setStatus} />
      </Group>
      {status && <Text size="sm">{status}</Text>}
    </Stack>
  );
};
