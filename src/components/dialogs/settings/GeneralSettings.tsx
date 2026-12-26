import {
  Group,
  SegmentedControl,
  Stack,
  useMantineColorScheme,
} from "@mantine/core";
import { Monitor, Moon, Sun, type LucideIcon } from "lucide-react";
import { SettingsGroup } from "./SettingsGroup";
import { UpdateSettings } from "./UpdateSettings";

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
      <SettingsGroup
        title="Appearance"
        description="Choose how the app looks. System follows your device setting."
      >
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
      </SettingsGroup>

      <UpdateSettings />
    </Stack>
  );
};
