import { SegmentedControl, Stack, Text, Title, useMantineColorScheme } from "@mantine/core";

type ColorSchemeOption = "light" | "dark" | "auto";

export const SettingsScreen = () => {
  const { colorScheme, setColorScheme } = useMantineColorScheme();

  return (
    <Stack className="screen" p="lg" gap="md">
      <Title order={2}>Settings</Title>
      <Stack gap="xs">
        <Text fw={500}>Theme</Text>
        <SegmentedControl
          value={colorScheme}
          onChange={(value) => setColorScheme(value as ColorSchemeOption)}
          data={[
            { value: "auto", label: "System" },
            { value: "light", label: "Light" },
            { value: "dark", label: "Dark" },
          ]}
        />
      </Stack>
    </Stack>
  );
};
