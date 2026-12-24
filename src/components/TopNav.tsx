import { Button, Group, Text } from "@mantine/core";
import { useAtomValue } from "jotai";
import { APP_ICON, NAV_ITEMS, type DialogId } from "../config/navigation";
import { isDirtyAtom } from "../state/script";

type TopNavProps = {
  onOpen: (dialog: DialogId) => void;
};

export const TopNav = ({ onOpen }: TopNavProps) => {
  const AppIcon = APP_ICON;
  const isDirty = useAtomValue(isDirtyAtom);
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
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
            <Button
              key={id}
              variant="subtle"
              size="compact-md"
              aria-label={label}
              onClick={() => onOpen(id)}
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
