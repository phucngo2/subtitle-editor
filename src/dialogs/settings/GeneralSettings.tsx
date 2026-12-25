import {
  SegmentedControl,
  Stack,
  Text,
  useMantineColorScheme,
} from "@mantine/core";

type ColorSchemeOption = "light" | "dark" | "auto";

export const GeneralSettings = () => {
  const { colorScheme, setColorScheme } = useMantineColorScheme();

  return (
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
  );
};
