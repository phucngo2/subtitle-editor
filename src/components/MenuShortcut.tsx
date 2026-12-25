/** Shortcut text shown on the right side of a menu item. */
export const MenuShortcut = ({ children }: { children: string }) => (
  <span className="tooltip-shortcut">{children}</span>
);
