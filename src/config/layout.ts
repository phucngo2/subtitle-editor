export type ToolbarItem =
  | "openMedia"
  | "undoRedo"
  | "zoom"
  | "frameRate"
  | "add"
  | "duplicate"
  | "clipboard"
  | "splitJoin"
  | "delete"
  | "selection";

/** Control bar items in their order on the bar, with the labels used in Settings. */
export const TOOLBAR_ITEMS: { value: ToolbarItem; label: string }[] = [
  { value: "openMedia", label: "Open media" },
  { value: "undoRedo", label: "Undo and redo" },
  { value: "zoom", label: "Timeline zoom" },
  { value: "frameRate", label: "Frame rate" },
  { value: "add", label: "Add subtitle" },
  { value: "duplicate", label: "Duplicate" },
  { value: "clipboard", label: "Copy, cut and paste" },
  { value: "splitJoin", label: "Split and join" },
  { value: "delete", label: "Delete" },
  { value: "selection", label: "Selection count" },
];
