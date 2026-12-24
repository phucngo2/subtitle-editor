import { Button, FileButton, Group, Stack, Text } from "@mantine/core";
import { useAtomValue, useSetAtom } from "jotai";
import { FolderOpen } from "lucide-react";
import { useState } from "react";
import { AssFileActions } from "../components/AssFileActions";
import { pendingMediaFileAtom } from "../state/media";
import { scriptAtom } from "../state/script";

export const FileDialog = () => {
  const script = useAtomValue(scriptAtom);
  const setPendingMedia = useSetAtom(pendingMediaFileAtom);
  const [status, setStatus] = useState<string | null>(null);

  return (
    <Stack gap="md" className="dialog-content">
      <Text c="dimmed">{script.events.length} subtitles loaded</Text>
      <Group gap="xs" wrap="wrap" aria-label="Media and subtitle files">
        <FileButton
          onChange={(file) => file && setPendingMedia(file)}
          accept="video/*,audio/*"
        >
          {(props) => (
            <Button
              {...props}
              leftSection={<FolderOpen size={16} aria-hidden="true" />}
            >
              Open media
            </Button>
          )}
        </FileButton>
        <AssFileActions onStatus={setStatus} />
      </Group>
      {status && <Text size="sm">{status}</Text>}
    </Stack>
  );
};
