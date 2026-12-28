import {
  Checkbox,
  Group,
  SegmentedControl,
  Stack,
  Switch,
} from "@mantine/core";
import { useAtom } from "jotai";
import { PanelLeft, PanelRight } from "lucide-react";
import {
  navLayoutAtom,
  showAppTitleAtom,
  showToolbarAtom,
  toolbarItemsAtom,
  type NavLayout,
} from "../../../state/layout";
import { TOOLBAR_ITEMS, type ToolbarItem } from "../../../config/layout";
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

export const LayoutSettings = () => {
  const [navLayout, setNavLayout] = useAtom(navLayoutAtom);
  const [showTitle, setShowTitle] = useAtom(showAppTitleAtom);
  const [showToolbar, setShowToolbar] = useAtom(showToolbarAtom);
  const [toolbarItems, setToolbarItems] = useAtom(toolbarItemsAtom);

  return (
    <Stack gap="md">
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
