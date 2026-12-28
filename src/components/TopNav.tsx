import { Button, Group, Text } from "@mantine/core";
import { useAtomValue, useSetAtom } from "jotai";
import { Pencil, Wrench } from "lucide-react";
import {
  APP_ICON,
  EDIT_GROUPS,
  NAV_ITEMS,
  TOOL_GROUPS,
} from "../config/navigation";
import { GroupedMenu } from "./GroupedMenu";
import { isDirtyAtom } from "../state/script";
import { updateAvailableAtom } from "../state/update";
import { FileMenu } from "./FileMenu";
import { dialogAtom } from "../state/ui";

export const TopNav = () => {
  const AppIcon = APP_ICON;
  const isDirty = useAtomValue(isDirtyAtom);
  const hasUpdate = useAtomValue(updateAvailableAtom);
  const setDialog = useSetAtom(dialogAtom);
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
            <Text size="xs" c="yellow.7" fw={500} mr="xs">
              Unsaved changes
            </Text>
          )}
          <FileMenu />
          <GroupedMenu label="Edit" icon={Pencil} groups={EDIT_GROUPS} />
          <GroupedMenu label="Tools" icon={Wrench} groups={TOOL_GROUPS} />
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const showUpdate = id === "settings" && hasUpdate;
            return (
              <Button
                key={id}
                variant="subtle"
                className={showUpdate ? "top-nav-update" : undefined}
                pr={showUpdate ? 22 : undefined}
                aria-label={showUpdate ? `${label}, update available` : label}
                onClick={() => setDialog(id)}
              >
                <Icon size={18} aria-hidden="true" />
                <span className="top-nav-label">{label}</span>
                {showUpdate && (
                  <span className="top-nav-update-dot" aria-hidden="true" />
                )}
              </Button>
            );
          })}
        </Group>
      </Group>
    </header>
  );
};
