import { SegmentedControl, Stack, Switch } from "@mantine/core";
import { useAtom } from "jotai";
import { CpsSettings } from "./CpsSettings";
import { LineFieldSettings } from "./LineFieldSettings";
import { NewSubtitleDefaults } from "./NewSubtitleDefaults";
import { SettingsCard } from "./SettingsCard";
import { SpellCheckSettings } from "./SpellCheckSettings";
import { SubtitleStatsSettings } from "./SubtitleStatsSettings";
import { PreferenceNumber } from "./PreferenceNumber";
import { SettingsGroup } from "./SettingsGroup";
import {
  confirmDeleteAtom,
  inheritActorAtom,
  inheritEffectAtom,
  inheritStyleAtom,
  lineLengthWarningAtom,
  softBreakTagAtom,
  tagHelpAtom,
  tagHighlightAtom,
  showLineBreakTagsAtom,
} from "@/modules/settings/state/preferences";

/** The subtitle editor panel: its fields, the counts under the text box, and proofing. */
export const EditorSettings = () => {
  const [softBreak, setSoftBreak] = useAtom(softBreakTagAtom);
  const [showTags, setShowTags] = useAtom(showLineBreakTagsAtom);
  const [highlightTags, setHighlightTags] = useAtom(tagHighlightAtom);
  const [tagHelp, setTagHelp] = useAtom(tagHelpAtom);
  const [inheritStyle, setInheritStyle] = useAtom(inheritStyleAtom);
  const [inheritActor, setInheritActor] = useAtom(inheritActorAtom);
  const [inheritEffect, setInheritEffect] = useAtom(inheritEffectAtom);
  const [confirmDelete, setConfirmDelete] = useAtom(confirmDeleteAtom);
  return (
    <Stack gap="md">
      <SettingsCard
        title="New subtitles"
        description="Pressing Enter, adding or drawing a subtitle copies these from the selected subtitle. Turn off a field to use the default style and leave the actor and effect empty. Style, actor and layer can also be fixed for every new subtitle."
      >
        <SettingsGroup
          title="Copy style"
          action={
            <Switch
              aria-label="Copy style"
              checked={inheritStyle}
              onChange={(event) => setInheritStyle(event.currentTarget.checked)}
            />
          }
        />
        <SettingsGroup
          title="Copy actor"
          action={
            <Switch
              aria-label="Copy actor"
              checked={inheritActor}
              onChange={(event) => setInheritActor(event.currentTarget.checked)}
            />
          }
        />
        <SettingsGroup
          title="Copy effect"
          action={
            <Switch
              aria-label="Copy effect"
              checked={inheritEffect}
              onChange={(event) =>
                setInheritEffect(event.currentTarget.checked)
              }
            />
          }
        />
        <NewSubtitleDefaults />
      </SettingsCard>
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
          title="Show line break tags"
          description="On: \N and \n show as text in the text box. Off: each \N shows as a new line."
          action={
            <Switch
              aria-label="Show line break tags"
              checked={showTags}
              onChange={(event) => setShowTags(event.currentTarget.checked)}
            />
          }
        />
        <SettingsGroup
          title="Shift+Enter inserts"
          description="The line break code Shift+Enter inserts in the text box."
        >
          <SegmentedControl
            aria-label="Shift+Enter inserts"
            value={softBreak}
            onChange={(value) => {
              if (value === "\\N" || value === "\\n") setSoftBreak(value);
            }}
            data={[
              { value: "\\N", label: "\\N" },
              { value: "\\n", label: "\\n" },
            ]}
          />
        </SettingsGroup>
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
          title="Confirm before deleting subtitles"
          description="Ask before the Delete key or the Delete button removes the selected subtitles. Cut does not ask."
          action={
            <Switch
              aria-label="Confirm before deleting subtitles"
              checked={confirmDelete}
              onChange={(event) =>
                setConfirmDelete(event.currentTarget.checked)
              }
            />
          }
        />
      </SettingsCard>
    </Stack>
  );
};
