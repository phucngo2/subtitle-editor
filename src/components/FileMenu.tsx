import { Button, FileButton, Menu } from "@mantine/core";
import { useAtomValue, useSetAtom } from "jotai";
import {
  FileDown,
  FilePlus,
  FileText,
  FileUp,
  Clapperboard,
  Files,
  FolderOpen,
  Film,
  Info,
  Music,
  Save,
  X,
} from "lucide-react";
import { useSaveDocument } from "@/modules/ass/hooks/useSaveDocument";
import { useHotkeyLabels } from "@/modules/hotkeys/hooks/useHotkeyLabels";
import {
  audioTrackFileAtom,
  loadedMediaFileAtom,
  mediaCloseRequestAtom,
  pendingAudioFileAtom,
  pendingMediaFileAtom,
} from "@/modules/media/state/media";
import {
  importScriptAtom,
  isDirtyAtom,
  newScriptAtom,
  scriptAtom,
} from "@/modules/ass/state/script";
import { dialogAtom } from "@/state/ui";
import { createEmptyScript, parseAss } from "@/modules/ass/utils/ass";
import {
  parseCueScript,
  SUBTITLE_IMPORT_ACCEPT,
  subtitleFormatOf,
} from "@/modules/ass/utils/cues";
import { notify } from "@/helpers/notify";
import { MEDIA_ACCEPT, pickFile } from "@/modules/ass/utils/pickFile";
import { MenuScroll } from "./MenuScroll";
import { MenuShortcut } from "./MenuShortcut";

/** The File menu: New, Open media, Import subtitles (.ass, .srt, .vtt), Save As, Save and Export Text. It reports through toasts. */
export const FileMenu = () => {
  const isDirty = useAtomValue(isDirtyAtom);
  const script = useAtomValue(scriptAtom);
  const setPendingMedia = useSetAtom(pendingMediaFileAtom);
  const setPendingAudio = useSetAtom(pendingAudioFileAtom);
  const setCloseRequest = useSetAtom(mediaCloseRequestAtom);
  const loadedMedia = useAtomValue(loadedMediaFileAtom);
  const audioTrack = useAtomValue(audioTrackFileAtom);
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
      const content = await file.text();
      const format = subtitleFormatOf(file.name) ?? "ass";
      // SRT and WebVTT carry no styles, so their lines use the current style library.
      const parsed =
        format === "ass"
          ? parseAss(content)
          : parseCueScript(content, format, {
              ...createEmptyScript(),
              styles: script.styles,
            });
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
      <Menu.Dropdown p={0}>
        <MenuScroll>
          <Menu.Label>Project</Menu.Label>
          <Menu.Item
            leftSection={<FilePlus size={16} aria-hidden="true" />}
            onClick={handleNew}
            rightSection={<MenuShortcut>{hotkey("file.new")}</MenuShortcut>}
          >
            New
          </Menu.Item>
          <Menu.Item
            leftSection={<FolderOpen size={16} aria-hidden="true" />}
            rightSection={<MenuShortcut>{hotkey("file.open")}</MenuShortcut>}
            onClick={() =>
              void pickFile(MEDIA_ACCEPT).then((file) => {
                if (file) setPendingMedia(file);
              })
            }
          >
            Open media
          </Menu.Item>
          <Menu.Item
            leftSection={<Music size={16} aria-hidden="true" />}
            disabled={!loadedMedia}
            onClick={() =>
              void pickFile(MEDIA_ACCEPT).then((file) => {
                if (file) setPendingAudio(file);
              })
            }
          >
            Open audio track
          </Menu.Item>
          <Menu.Item
            leftSection={<X size={16} aria-hidden="true" />}
            disabled={!loadedMedia}
            onClick={() => setCloseRequest("video")}
          >
            Close video
          </Menu.Item>
          <Menu.Item
            leftSection={<X size={16} aria-hidden="true" />}
            disabled={!audioTrack}
            onClick={() => setCloseRequest("audio")}
          >
            Close audio track
          </Menu.Item>
          <Menu.Item
            leftSection={<Clapperboard size={16} aria-hidden="true" />}
            onClick={() => setDialog("dummyVideo")}
          >
            Open dummy video
          </Menu.Item>
          <Menu.Item
            leftSection={<Info size={16} aria-hidden="true" />}
            onClick={() => setDialog("scriptProperties")}
          >
            Script Properties
          </Menu.Item>
          <Menu.Item
            leftSection={<Film size={16} aria-hidden="true" />}
            onClick={() => setDialog("mediaProperties")}
          >
            Media Properties
          </Menu.Item>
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
          <FileButton onChange={handleImport} accept={SUBTITLE_IMPORT_ACCEPT}>
            {(props) => (
              <Menu.Item
                {...props}
                leftSection={<FileUp size={16} aria-hidden="true" />}
              >
                Import subtitles
              </Menu.Item>
            )}
          </FileButton>
          <Menu.Item
            leftSection={<FileText size={16} aria-hidden="true" />}
            onClick={() => setDialog("exportText")}
          >
            Export Text
          </Menu.Item>
        </MenuScroll>
      </Menu.Dropdown>
    </Menu>
  );
};
