import { ScrollArea, Stack, Tabs, Text } from "@mantine/core";
import { GeneralSettings } from "./settings/GeneralSettings";
import { HotkeySettings } from "./settings/HotkeySettings";

/** Add new settings as a Tabs.Tab and Tabs.Panel here. */
export const SettingsDialog = () => (
  <Stack gap="md" className="dialog-content">
    <ScrollArea.Autosize
      mah="70vh"
      type="auto"
      className="settings-dialog-body"
    >
      <Tabs defaultValue="general" className="settings-dialog-tabs">
        <Tabs.List>
          <Tabs.Tab value="general">General</Tabs.Tab>
          <Tabs.Tab value="hotkeys">Hotkeys</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="general" pt="md">
          <GeneralSettings />
        </Tabs.Panel>
        <Tabs.Panel value="hotkeys" pt="md">
          <HotkeySettings />
        </Tabs.Panel>
      </Tabs>
    </ScrollArea.Autosize>
    <Text size="sm" c="dimmed" ta="center">
      Version {__APP_VERSION__}
    </Text>
  </Stack>
);
