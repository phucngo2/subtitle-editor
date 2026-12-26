import { Stack } from "@mantine/core";
import { CpsSettings } from "./CpsSettings";
import { SpellCheckSettings } from "./SpellCheckSettings";

export const SubtitleSettings = () => (
  <Stack gap="lg">
    <CpsSettings />
    <SpellCheckSettings />
  </Stack>
);
