import { ScrollArea } from "@mantine/core";
import type { ReactNode } from "react";

/** Leaves room for the top bar and a margin, so a long menu never runs past the window. */
const MENU_MAX_HEIGHT = "calc(100dvh - 96px)";

/**
 * Scrolls a menu's items with Mantine's scrollbar when they are taller than the window. Use it in
 * a `Menu.Dropdown` with `p={0}`: the padding moves inside the scroll area, so items scroll right
 * up to the menu's border instead of being cut off short of it.
 */
export const MenuScroll = ({ children }: { children: ReactNode }) => (
  <ScrollArea.Autosize
    className="menu-scroll"
    mah={MENU_MAX_HEIGHT}
    type="auto"
    scrollbars="y"
  >
    <div className="menu-scroll-content">{children}</div>
  </ScrollArea.Autosize>
);
