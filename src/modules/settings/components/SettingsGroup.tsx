import { Group, InputDescription, InputLabel, Stack } from "@mantine/core";
import type { ReactNode } from "react";

type SettingsGroupProps = {
  title: string;
  description?: string;
  /** Optional control shown on the right of the title, e.g. a switch. */
  action?: ReactNode;
  children?: ReactNode;
};

/**
 * Uses Mantine's input label and description so a switch row reads the same as a Select or
 * NumberField, which get their label and description from the same components.
 */
export const SettingsGroup = ({
  title,
  description,
  action,
  children,
}: SettingsGroupProps) => (
  <Stack gap="xs">
    <Group justify="space-between" wrap="nowrap" align="flex-start">
      <div>
        <InputLabel component="div">{title}</InputLabel>
        {description && <InputDescription>{description}</InputDescription>}
      </div>
      {action}
    </Group>
    {children}
  </Stack>
);
