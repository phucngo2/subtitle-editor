import { atomWithStorage } from "jotai/utils";
import { TOOLBAR_ITEMS, type ToolbarItem } from "../config/layout";

/** Which side of the top bar holds the menus; the app title takes the other side. */
export type NavLayout = "title-left" | "menus-left";
export const navLayoutAtom = atomWithStorage<NavLayout>(
  "layout.navLayout",
  "title-left",
);

/** Shows the app logo and title in the top bar. */
export const showAppTitleAtom = atomWithStorage("layout.showAppTitle", true);

/** Shows the editor control bar under the top bar. */
export const showToolbarAtom = atomWithStorage("layout.showToolbar", true);

export const toolbarItemsAtom = atomWithStorage<ToolbarItem[]>(
  "layout.toolbarItems",
  TOOLBAR_ITEMS.map((item) => item.value),
);
