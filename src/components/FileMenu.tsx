import { Button, FileButton, Menu } from "@mantine/core";
import { useAtomValue, useSetAtom } from "jotai";
import {
  FileDown,
  FilePlus,
  FileText,
  FileUp,
  Files,
  FolderOpen,
  Save,
} from "lucide-react";
import { useSaveDocument } from "../hooks/useSaveDocument";
import { useHotkeyLabels } from "../hooks/useHotkeyLabels";
import { pendingMediaFileAtom } from "../state/media";
import { importScriptAtom, isDirtyAtom, newScriptAtom } from "../state/script";
import { dialogAtom } from "../state/ui";
import { parseAss } from "../utils/ass/ass";
import { notify } from "../utils/notify";
import { MEDIA_ACCEPT } from "../utils/pickFile";
import { MenuShortcut } from "./MenuShortcut";

/** The File menu: New, Open media, Import .ass, Save As, Save and Export Text. It reports through toasts. */
export const FileMenu = () => {
  const isDirty = useAtomValue(isDirtyAtom);
  const setPendingMedia = useSetAtom(pendingMediaFileAtom);
  const setDialog = useSetAtom(dialogAtom);

  const importScript = useSetAtom(importScriptAtom);
  const newScript = useSetAtom(newScriptAtom);
  const { save, saveAs, unlinkTarget } = useSaveDocument(notify);
  const hotkey = useHotkeyLabels();

  // A new script has no file yet, so the next Save asks where to write it instead of overwriting the old file.
  const handleNew = () => {
    newScript();
    unlinkTarget();
  };

  const handleImport = async (file: File | null) => {
    if (!file) return;
    try {
      const parsed = parseAss(await file.text());
      importScript(parsed);
      notify(`Imported ${file.name} (${parsed.events.length} subtitles)`);
    } catch (error) {
      notify(
        `Import failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  };

  return (
    <Menu trigger="click-hover" position="bottom" withinPortal>
      <Menu.Target>
        <Button variant="subtle" aria-label="File">
          <Files size={18} aria-hidden="true" />
          <span className="top-nav-label">File</span>
        </Button>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Label>Project</Menu.Label>
        <Menu.Item
          leftSection={<FilePlus size={16} aria-hidden="true" />}
          onClick={handleNew}
          rightSection={<MenuShortcut>{hotkey("file.new")}</MenuShortcut>}
        >
          New
        </Menu.Item>
        <FileButton
          onChange={(file) => file && setPendingMedia(file)}
          accept={MEDIA_ACCEPT}
        >
          {(props) => (
            <Menu.Item
              {...props}
              leftSection={<FolderOpen size={16} aria-hidden="true" />}
              rightSection={<MenuShortcut>{hotkey("file.open")}</MenuShortcut>}
            >
              Open media
            </Menu.Item>
          )}
        </FileButton>
        <Menu.Divider />
        <Menu.Label>Save</Menu.Label>
        <Menu.Item
          fw={isDirty ? 700 : undefined}
          leftSection={<Save size={16} aria-hidden="true" />}
          rightSection={<MenuShortcut>{hotkey("file.save")}</MenuShortcut>}
          onClick={() => void save()}
        >
          Save
        </Menu.Item>
        <Menu.Item
          leftSection={<FileDown size={16} aria-hidden="true" />}
          rightSection={<MenuShortcut>{hotkey("file.saveAs")}</MenuShortcut>}
          onClick={() => void saveAs()}
        >
          Save As
        </Menu.Item>
        <Menu.Divider />
        <Menu.Label>Import / Export</Menu.Label>
        <FileButton onChange={handleImport} accept=".ass">
          {(props) => (
            <Menu.Item
              {...props}
              leftSection={<FileUp size={16} aria-hidden="true" />}
            >
              Import .ass
            </Menu.Item>
          )}
        </FileButton>
        <Menu.Item
          leftSection={<FileText size={16} aria-hidden="true" />}
          onClick={() => setDialog("exportText")}
        >
          Export Text
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
};
