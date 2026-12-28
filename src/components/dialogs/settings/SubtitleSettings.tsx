import { Stack } from "@mantine/core";
import { CpsSettings } from "./CpsSettings";
import { ListColumnSettings } from "./ListColumnSettings";
import { SpellCheckSettings } from "./SpellCheckSettings";
import { SubtitleStatsSettings } from "./SubtitleStatsSettings";

export const SubtitleSettings = () => (
  <Stack gap="lg">
    <SubtitleStatsSettings />
    <CpsSettings />
    <SpellCheckSettings />
    <ListColumnSettings />
  </Stack>
);
