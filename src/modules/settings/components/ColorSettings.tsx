import { Stack } from "@mantine/core";
import { SettingsCard } from "./SettingsCard";
import { SyntaxColorSettings } from "./SyntaxColorSettings";

/** Syntax highlight colors for the editor and subtitle list. */
export const ColorSettings = () => (
  <Stack gap="md">
    <SettingsCard
      title="Syntax colors"
      description="Colors for ASS tags and text in the editor and subtitle list."
    >
      <SyntaxColorSettings />
    </SettingsCard>
  </Stack>
);
