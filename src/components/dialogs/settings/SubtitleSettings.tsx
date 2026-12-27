import { Stack } from "@mantine/core";
import { CpsSettings } from "./CpsSettings";
import { SpellCheckSettings } from "./SpellCheckSettings";
import { SubtitleStatsSettings } from "./SubtitleStatsSettings";

export const SubtitleSettings = () => (
  <Stack gap="lg">
    <SubtitleStatsSettings />
    <CpsSettings />
    <SpellCheckSettings />
  </Stack>
);
