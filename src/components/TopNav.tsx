import { Button, Group, Menu, Text } from "@mantine/core";
import { useAtomValue, useSetAtom } from "jotai";
import { Pencil } from "lucide-react";
import { APP_ICON, EDIT_ITEMS, NAV_ITEMS } from "../config/navigation";
import { useHotkeyLabels } from "../hooks/useHotkeyLabels";
import { isDirtyAtom } from "../state/script";
import { FileMenu } from "./FileMenu";
import { dialogAtom } from "../state/ui";

export const TopNav = () => {
  const AppIcon = APP_ICON;
  const isDirty = useAtomValue(isDirtyAtom);
  const setDialog = useSetAtom(dialogAtom);
  const hotkey = useHotkeyLabels();
  const editMenu = (
    <Menu trigger="click-hover" position="bottom" withinPortal>
      <Menu.Target>
        <Button variant="subtle" size="compact-md" aria-label="Edit">
          <Pencil size={18} aria-hidden="true" />
          <span className="top-nav-label">Edit</span>
        </Button>
      </Menu.Target>
      <Menu.Dropdown>
        {EDIT_ITEMS.map(({ id, label, icon: Icon, hotkey: hotkeyId }) => (
          <Menu.Item
            key={id}
            leftSection={<Icon size={16} aria-hidden="true" />}
            rightSection={
              hotkeyId ? (
                <span className="tooltip-shortcut">{hotkey(hotkeyId)}</span>
              ) : null
            }
            onClick={() => setDialog(id)}
          >
            {label}
          </Menu.Item>
        ))}
      </Menu.Dropdown>
    </Menu>
  );
  return (
    <header className="top-nav glass-bar">
      <Group
        className="top-nav-inner"
        justify="space-between"
        wrap="nowrap"
        gap="xs"
      >
        <Group gap="xs" wrap="nowrap">
          <AppIcon size={20} aria-hidden="true" />
          <Text fw={600} size="sm">
            Subtitle Editor
          </Text>
        </Group>
        <Group
          gap={4}
          wrap="nowrap"
          aria-label="Main navigation"
          component="nav"
        >
          {isDirty && (
            <Text size="sm" c="yellow.7" fw={500} mr="xs">
              Unsaved changes
            </Text>
          )}
          <FileMenu />
          {editMenu}
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
            <Button
              key={id}
              variant="subtle"
              size="compact-md"
              aria-label={label}
              onClick={() => setDialog(id)}
            >
              <Icon size={18} aria-hidden="true" />
              <span className="top-nav-label">{label}</span>
            </Button>
          ))}
        </Group>
      </Group>
    </header>
  );
};
