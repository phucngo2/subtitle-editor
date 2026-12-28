import { Button, Menu } from "@mantine/core";
import { useSetAtom } from "jotai";
import type { LucideIcon } from "lucide-react";
import { Fragment } from "react";
import type { MenuGroup } from "@/config/navigation";
import { useHotkeyLabels } from "@/modules/hotkeys/hooks/useHotkeyLabels";
import { dialogAtom } from "@/state/ui";
import { MenuScroll } from "./MenuScroll";

type GroupedMenuProps = {
  label: string;
  icon: LucideIcon;
  groups: MenuGroup[];
};

/** A top bar menu of dialogs in labelled sections, such as Edit and Tools. */
export const GroupedMenu = ({
  label,
  icon: Icon,
  groups,
}: GroupedMenuProps) => {
  const setDialog = useSetAtom(dialogAtom);
  const hotkey = useHotkeyLabels();

  return (
    <Menu trigger="click-hover" position="bottom" withinPortal>
      <Menu.Target>
        <Button variant="subtle" aria-label={label}>
          <Icon size={18} aria-hidden="true" />
          <span className="top-nav-label">{label}</span>
        </Button>
      </Menu.Target>
      <Menu.Dropdown p={0}>
        <MenuScroll>
          {groups.map((group, index) => (
            <Fragment key={group.label}>
              {index > 0 && <Menu.Divider />}
              <Menu.Label>{group.label}</Menu.Label>
              {group.items.map(
                ({
                  id,
                  label: itemLabel,
                  icon: ItemIcon,
                  hotkey: hotkeyId,
                }) => (
                  <Menu.Item
                    key={id}
                    leftSection={<ItemIcon size={16} aria-hidden="true" />}
                    rightSection={
                      hotkeyId ? (
                        <span className="tooltip-shortcut">
                          {hotkey(hotkeyId)}
                        </span>
                      ) : null
                    }
                    onClick={() => setDialog(id)}
                  >
                    {itemLabel}
                  </Menu.Item>
                ),
              )}
            </Fragment>
          ))}
        </MenuScroll>
      </Menu.Dropdown>
    </Menu>
  );
};
