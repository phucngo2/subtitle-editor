import {
  Group,
  SegmentedControl,
  Stack,
  Text,
  useMantineColorScheme,
} from "@mantine/core";
import { Monitor, Moon, Sun, type LucideIcon } from "lucide-react";
import { SpellCheckSettings } from "./SpellCheckSettings";
import { TimelineSettings } from "./TimelineSettings";

type ColorSchemeOption = "light" | "dark" | "auto";

const THEME_OPTIONS: {
  value: ColorSchemeOption;
  label: string;
  icon: LucideIcon;
}[] = [
  { value: "auto", label: "System", icon: Monitor },
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
];

export const GeneralSettings = () => {
  const { colorScheme, setColorScheme } = useMantineColorScheme();

  return (
    <Stack gap="lg">
      <Stack gap="xs">
        <Text fw={500}>Appearance</Text>
        <Text size="sm" c="dimmed">
          Choose how the app looks. System follows your device setting.
        </Text>
        <SegmentedControl
          fullWidth
          value={colorScheme}
          onChange={(value) => setColorScheme(value as ColorSchemeOption)}
          data={THEME_OPTIONS.map(({ value, label, icon: Icon }) => ({
            value,
            label: (
              <Group gap={6} justify="center" wrap="nowrap">
                <Icon size={16} />
                <span>{label}</span>
              </Group>
            ),
          }))}
        />
      </Stack>

      <Stack gap="xs">
        <Text fw={500}>Editing</Text>
        <Text size="sm" c="dimmed">
          Helpers for typing subtitle text.
        </Text>
        <SpellCheckSettings />
      </Stack>

      <Stack gap="xs">
        <Text fw={500}>Timeline</Text>
        <Text size="sm" c="dimmed">
          What the timeline draws under the subtitle blocks.
        </Text>
        <TimelineSettings />
      </Stack>
    </Stack>
  );
};
