import { Stack, Switch } from "@mantine/core";
import { useAtom } from "jotai";
import { CpsSettings } from "./CpsSettings";
import { LineFieldSettings } from "./LineFieldSettings";
import { SettingsCard } from "./SettingsCard";
import { SpellCheckSettings } from "./SpellCheckSettings";
import { SubtitleStatsSettings } from "./SubtitleStatsSettings";
import { PreferenceNumber } from "./PreferenceNumber";
import { SettingsGroup } from "./SettingsGroup";
import {
  lineLengthWarningAtom,
  softBreakShortcutAtom,
  tagHelpAtom,
  tagHighlightAtom,
} from "@/modules/settings/state/preferences";

/** The subtitle editor panel: its fields, the counts under the text box, and proofing. */
export const EditorSettings = () => {
  const [softBreak, setSoftBreak] = useAtom(softBreakShortcutAtom);
  const [highlightTags, setHighlightTags] = useAtom(tagHighlightAtom);
  const [tagHelp, setTagHelp] = useAtom(tagHelpAtom);
  return (
    <Stack gap="md">
      <SettingsCard title="Fields">
        <LineFieldSettings />
      </SettingsCard>
      <SettingsCard
        title="Counts"
        description="Shown under the text box for the selected subtitle."
      >
        <SubtitleStatsSettings />
      </SettingsCard>
      <SettingsCard title="Reading speed">
        <CpsSettings />
      </SettingsCard>
      <SettingsCard title="Proofing">
        <SpellCheckSettings />
        <PreferenceNumber
          atom={lineLengthWarningAtom}
          label="Line length warning"
          description="Warn when a visible line exceeds this many characters. Set to 0 to disable."
          min={0}
          max={10000}
        />
      </SettingsCard>
      <SettingsCard title="Text editing">
        <SettingsGroup
          title="ASS tag syntax highlighting"
          action={
            <Switch
              aria-label="ASS tag syntax highlighting"
              checked={highlightTags}
              onChange={(event) =>
                setHighlightTags(event.currentTarget.checked)
              }
            />
          }
        />
        <SettingsGroup
          title="Contextual ASS tag help"
          description="Shows help for the override tag at the caret."
          action={
            <Switch
              aria-label="Contextual ASS tag help"
              checked={tagHelp}
              onChange={(event) => setTagHelp(event.currentTarget.checked)}
            />
          }
        />
        <SettingsGroup
          title="Shift+Enter inserts a soft break"
          description={
            "Inserts the ASS soft line break \\n instead of a hard line break."
          }
          action={
            <Switch
              aria-label="Shift+Enter inserts a soft break"
              checked={softBreak}
              onChange={(event) => setSoftBreak(event.currentTarget.checked)}
            />
          }
        />
      </SettingsCard>
    </Stack>
  );
};
