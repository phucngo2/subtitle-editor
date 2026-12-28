import {
  Checkbox,
  Group,
  SegmentedControl,
  Slider,
  Stack,
  Switch,
  useMantineColorScheme,
} from "@mantine/core";
import { useAtom } from "jotai";
import { PanelLeft, PanelRight, Type } from "lucide-react";
import {
  controlSizeAtom,
  TEXT_SIZE_MAX,
  TEXT_SIZE_MIN,
  TEXT_SIZE_STEP,
  textSizeAtom,
  type ControlSize,
} from "@/state/controlSize";
import {
  navLayoutAtom,
  showAppTitleAtom,
  showToolbarAtom,
  toolbarItemsAtom,
  type NavLayout,
} from "@/state/layout";
import { TOOLBAR_ITEMS, type ToolbarItem } from "@/config/layout";
import {
  CONTROL_SIZE_OPTIONS,
  THEME_OPTIONS,
  type ColorSchemeOption,
} from "@/modules/settings/config/settings";
import { SettingsCard } from "./SettingsCard";
import { SettingsGroup } from "./SettingsGroup";

/** Keeps the stored order matching the settings list, whatever order boxes were ticked in. */
const inOrder = <T extends string>(
  options: { value: T }[],
  values: string[],
): T[] =>
  options
    .map((option) => option.value)
    .filter((value) => values.includes(value));

export const AppearanceSettings = () => {
  const { colorScheme, setColorScheme } = useMantineColorScheme();
  const [controlSize, setControlSize] = useAtom(controlSizeAtom);
  const [textSize, setTextSize] = useAtom(textSizeAtom);
  const [navLayout, setNavLayout] = useAtom(navLayoutAtom);
  const [showTitle, setShowTitle] = useAtom(showAppTitleAtom);
  const [showToolbar, setShowToolbar] = useAtom(showToolbarAtom);
  const [toolbarItems, setToolbarItems] = useAtom(toolbarItemsAtom);

  return (
    <Stack gap="md">
      <SettingsCard title="Theme">
        <SettingsGroup
          title="Color scheme"
          description="Light, dark, or System to follow your device."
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
      </SettingsCard>
      <SettingsCard title="Size">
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
      </SettingsCard>
      <SettingsCard title="Navigation bar">
        <SettingsGroup
          title="Menu position"
          description="Which side the menus sit on. The app title takes the other side."
        >
          <SegmentedControl
            aria-label="Navigation bar layout"
            value={navLayout}
            onChange={(value) => setNavLayout(value as NavLayout)}
            data={[
              {
                value: "menus-left",
                label: (
                  <Group gap={6} wrap="nowrap" justify="center">
                    <PanelLeft size={16} aria-hidden="true" />
                    Menu on left side
                  </Group>
                ),
              },
              {
                value: "title-left",
                label: (
                  <Group gap={6} wrap="nowrap" justify="center">
                    <PanelRight size={16} aria-hidden="true" />
                    Menu on right side
                  </Group>
                ),
              },
            ]}
          />
        </SettingsGroup>
        <SettingsGroup
          title="App logo and title"
          description="Shows the logo and app title in the navigation bar."
          action={
            <Switch
              aria-label="App logo and title"
              checked={showTitle}
              onChange={(event) => setShowTitle(event.currentTarget.checked)}
            />
          }
        />
      </SettingsCard>
      <SettingsCard title="Control bar">
        <SettingsGroup
          title="Show control bar"
          description="The row of editing buttons above the editor. Hidden actions stay in the menus and hotkeys."
          action={
            <Switch
              aria-label="Control bar"
              checked={showToolbar}
              onChange={(event) => setShowToolbar(event.currentTarget.checked)}
            />
          }
        >
          <Checkbox.Group
            aria-label="Control bar items"
            value={toolbarItems}
            onChange={(value) =>
              setToolbarItems(inOrder<ToolbarItem>(TOOLBAR_ITEMS, value))
            }
          >
            <Group gap="md" mt={4}>
              {TOOLBAR_ITEMS.map((item) => (
                <Checkbox
                  key={item.value}
                  value={item.value}
                  label={item.label}
                  disabled={!showToolbar}
                />
              ))}
            </Group>
          </Checkbox.Group>
        </SettingsGroup>
      </SettingsCard>
    </Stack>
  );
};
