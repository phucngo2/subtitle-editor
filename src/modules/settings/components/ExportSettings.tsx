import { Select, Stack, Switch, TextInput } from "@mantine/core";
import { useAtom } from "jotai";
import { PreferenceNumber } from "./PreferenceNumber";
import { SettingsCard } from "./SettingsCard";
import { SettingsGroup } from "./SettingsGroup";
import { WRAP_STYLES, YCBCR_MATRICES } from "@/config/dialogs";
import {
  exportBomAtom,
  exportConfirmOverwriteAtom,
  exportFileNamePatternAtom,
  exportFolderAtom,
  exportLineEndingAtom,
  newFileAssVersionAtom,
  newFileOriginalScriptAtom,
  newFilePlayResXAtom,
  newFilePlayResYAtom,
  newFileScaledBorderAndShadowAtom,
  newFileTitleAtom,
  newFileWrapStyleAtom,
  newFileYCbCrMatrixAtom,
} from "@/modules/settings/state/preferences";

export const ExportSettings = () => {
  const [assVersion, setAssVersion] = useAtom(newFileAssVersionAtom);
  const [title, setTitle] = useAtom(newFileTitleAtom);
  const [originalScript, setOriginalScript] = useAtom(
    newFileOriginalScriptAtom,
  );
  const [wrapStyle, setWrapStyle] = useAtom(newFileWrapStyleAtom);
  const [yCbCrMatrix, setYCbCrMatrix] = useAtom(newFileYCbCrMatrixAtom);
  const [scaled, setScaled] = useAtom(newFileScaledBorderAndShadowAtom);
  const [bom, setBom] = useAtom(exportBomAtom);
  const [lineEnding, setLineEnding] = useAtom(exportLineEndingAtom);
  const [folder, setFolder] = useAtom(exportFolderAtom);
  const [pattern, setPattern] = useAtom(exportFileNamePatternAtom);
  const [confirmOverwrite, setConfirmOverwrite] = useAtom(
    exportConfirmOverwriteAtom,
  );
  return (
    <Stack gap="md">
      <SettingsCard
        title="New files"
        description="Applied when a new script is created."
      >
        <Select
          label="ASS version"
          value={assVersion}
          onChange={(value) => {
            if (value === "v4.00+" || value === "v4.00") setAssVersion(value);
          }}
          data={[
            { value: "v4.00+", label: "v4.00+ (ASS)" },
            { value: "v4.00", label: "v4.00 (SSA)" },
          ]}
          allowDeselect={false}
        />
        <PreferenceNumber
          atom={newFilePlayResXAtom}
          label="PlayResX"
          description="Script resolution width. Use the video width for accurate positioning."
          min={16}
          max={16384}
          suffix=" px"
        />
        <PreferenceNumber
          atom={newFilePlayResYAtom}
          label="PlayResY"
          description="Script resolution height. Use the video height for accurate positioning."
          min={16}
          max={16384}
          suffix=" px"
        />
        <TextInput
          label="Title"
          description="Written to the script's Title field."
          value={title}
          onChange={(event) => setTitle(event.currentTarget.value)}
        />
        <TextInput
          label="Original script"
          description="Written to the Original Script field, usually your name."
          value={originalScript}
          onChange={(event) => setOriginalScript(event.currentTarget.value)}
        />
        <Select
          label="YCbCr matrix"
          value={yCbCrMatrix}
          onChange={(value) => {
            const match = YCBCR_MATRICES.find((item) => item.value === value);
            if (match) setYCbCrMatrix(match.value);
          }}
          data={YCBCR_MATRICES}
          allowDeselect={false}
        />
        <Select
          label="Wrap style"
          value={wrapStyle}
          onChange={(value) => {
            const match = WRAP_STYLES.find((item) => item.value === value);
            if (match) setWrapStyle(match.value);
          }}
          data={WRAP_STYLES}
          allowDeselect={false}
        />
        <SettingsGroup
          title="Scale border and shadow"
          description="Scales borders and shadows with the script resolution."
          action={
            <Switch
              aria-label="Scale border and shadow"
              checked={scaled}
              onChange={(event) => setScaled(event.currentTarget.checked)}
            />
          }
        />
      </SettingsCard>
      <SettingsCard title="File format">
        <SettingsGroup
          title="Byte order mark (BOM)"
          description="Adds a UTF-8 BOM at the start of the file. Some older tools need it to read non-ASCII text."
          action={
            <Switch
              aria-label="Byte order mark (BOM)"
              checked={bom}
              onChange={(event) => setBom(event.currentTarget.checked)}
            />
          }
        />
        <Select
          label="Line endings"
          value={lineEnding}
          onChange={(value) => {
            if (value === "lf" || value === "crlf") setLineEnding(value);
          }}
          data={[
            { value: "lf", label: "LF (Unix, macOS)" },
            { value: "crlf", label: "CRLF (Windows)" },
          ]}
          allowDeselect={false}
        />
      </SettingsCard>
      <SettingsCard title="Saving">
        <TextInput
          label="Default export folder"
          description="Used as the starting folder in the save dialog. Leave empty to use the system default."
          placeholder="e.g. /Users/me/Subtitles"
          value={folder}
          onChange={(event) => setFolder(event.currentTarget.value)}
        />
        <TextInput
          label="File name pattern"
          description="{video} is replaced with the video's name without its extension. Illegal characters are removed."
          value={pattern}
          onChange={(event) => setPattern(event.currentTarget.value)}
        />
        <SettingsGroup
          title="Confirm before overwriting"
          description="Ask before Save replaces the linked file. Save As always uses the system dialog, which asks on its own."
          action={
            <Switch
              aria-label="Confirm before overwriting"
              checked={confirmOverwrite}
              onChange={(event) =>
                setConfirmOverwrite(event.currentTarget.checked)
              }
            />
          }
        />
      </SettingsCard>
    </Stack>
  );
};
