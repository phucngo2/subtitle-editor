import {
  Group,
  SegmentedControl,
  Slider,
  Stack,
  useMantineColorScheme,
} from "@mantine/core";
import { Monitor, Moon, Sun, Type, type LucideIcon } from "lucide-react";
import { useAtom } from "jotai";
import {
  controlSizeAtom,
  TEXT_SIZE_MAX,
  TEXT_SIZE_MIN,
  TEXT_SIZE_STEP,
  textSizeAtom,
  type ControlSize,
} from "../../../state/controlSize";
import { SettingsGroup } from "./SettingsGroup";

type ColorSchemeOption = "light" | "dark" | "auto";

const CONTROL_SIZE_OPTIONS: { value: ControlSize; label: string }[] = [
  { value: "default", label: "Default" },
  { value: "large", label: "Large" },
];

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
  const [controlSize, setControlSize] = useAtom(controlSizeAtom);
  const [textSize, setTextSize] = useAtom(textSizeAtom);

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
      <SettingsGroup
        title="Control size"
        description="Size of buttons, fields, switches and icons across the app."
      >
        <SegmentedControl
          fullWidth
          value={controlSize === "large" ? "large" : "default"}
          onChange={(value) => setControlSize(value as ControlSize)}
          data={CONTROL_SIZE_OPTIONS}
        />
      </SettingsGroup>
      <SettingsGroup
        title="Text size"
        description="Scales the text and the rest of the interface."
      >
        <Group gap="sm" wrap="nowrap" align="center">
          <Type size={14} aria-hidden="true" />
          <Slider
            style={{ flex: 1 }}
            aria-label="Text size"
            min={TEXT_SIZE_MIN}
            max={TEXT_SIZE_MAX}
            step={TEXT_SIZE_STEP}
            value={textSize}
            onChange={setTextSize}
            label={(value) => `${value}%`}
            marks={[{ value: 100 }]}
          />
          <Type size={22} aria-hidden="true" />
        </Group>
      </SettingsGroup>
    </Stack>
  );
};
