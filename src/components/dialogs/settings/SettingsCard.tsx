import { Fieldset, Stack, Text } from "@mantine/core";
import type { ReactNode } from "react";

type SettingsCardProps = {
  title: string;
  description?: string;
  children: ReactNode;
};

/**
 * A group of related settings with its title in the border, the same fieldset look as the Style
 * editor and the Hotkeys section.
 */
export const SettingsCard = ({
  title,
  description,
  children,
}: SettingsCardProps) => (
  <Fieldset legend={title}>
    <Stack gap="lg">
      {description && (
        <Text size="xs" c="dimmed" mb={-8}>
          {description}
        </Text>
      )}
      {children}
    </Stack>
  </Fieldset>
);
