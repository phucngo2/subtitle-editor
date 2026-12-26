import { Group, Stack, Text } from "@mantine/core";
import type { ReactNode } from "react";

type SettingsGroupProps = {
  title: string;
  description?: string;
  /** Optional control shown on the right of the title, e.g. a switch. */
  action?: ReactNode;
  children?: ReactNode;
};

export const SettingsGroup = ({
  title,
  description,
  action,
  children,
}: SettingsGroupProps) => (
  <Stack gap="xs">
    <Group justify="space-between" wrap="nowrap">
      <Text fw={500}>{title}</Text>
      {action}
    </Group>
    {description && (
      <Text size="sm" c="dimmed">
        {description}
      </Text>
    )}
    {children}
  </Stack>
);
