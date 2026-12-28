import { Stack } from "@mantine/core";
import { CpsSettings } from "./CpsSettings";
import { LineFieldSettings } from "./LineFieldSettings";
import { SettingsCard } from "./SettingsCard";
import { SpellCheckSettings } from "./SpellCheckSettings";
import { SubtitleStatsSettings } from "./SubtitleStatsSettings";

/** The subtitle editor panel: its fields, the counts under the text box, and proofing. */
export const EditorSettings = () => (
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
    </SettingsCard>
  </Stack>
);
