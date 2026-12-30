import { Button, Menu } from "@mantine/core";
import { useAtomValue } from "jotai";
import { AppWindow, LogOut, RotateCw } from "lucide-react";
import { useHotkeyLabels } from "@/modules/hotkeys/hooks/useHotkeyLabels";
import { isDirtyAtom } from "@/modules/ass/state/script";
import { quitApp, isDesktopApp } from "@/modules/app/utils/quit";
import { reloadApp } from "@/modules/app/utils/reload";
import { MenuShortcut } from "./MenuShortcut";

/** App-level actions: reload, hard reload and quit (desktop only). */
export const AppMenu = () => {
  const dirty = useAtomValue(isDirtyAtom);
  const hotkey = useHotkeyLabels();

  return (
    <Menu trigger="click-hover" position="bottom-end" withinPortal>
      <Menu.Target>
        <Button variant="subtle" aria-label="App">
          <AppWindow size={18} aria-hidden="true" />
          <span className="top-nav-label">App</span>
        </Button>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Item
          leftSection={<RotateCw size={16} aria-hidden="true" />}
          rightSection={<MenuShortcut>{hotkey("view.reload")}</MenuShortcut>}
          onClick={() => void reloadApp({ hard: false, dirty })}
        >
          Reload
        </Menu.Item>
        <Menu.Item
          leftSection={<RotateCw size={16} aria-hidden="true" />}
          rightSection={
            <MenuShortcut>{hotkey("view.hardReload")}</MenuShortcut>
          }
          onClick={() => void reloadApp({ hard: true, dirty })}
        >
          Hard reload
        </Menu.Item>
        {isDesktopApp() && (
          <>
            <Menu.Divider />
            <Menu.Item
              leftSection={<LogOut size={16} aria-hidden="true" />}
              rightSection={<MenuShortcut>{hotkey("app.quit")}</MenuShortcut>}
              onClick={() => void quitApp({ dirty })}
            >
              Quit
            </Menu.Item>
          </>
        )}
      </Menu.Dropdown>
    </Menu>
  );
};
