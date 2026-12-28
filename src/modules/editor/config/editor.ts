/** Fields of the subtitle editor panel. */

export type LineNumberField = "layer" | "marginL" | "marginR" | "marginV";

export const LINE_NUMBER_FIELDS: {
  field: LineNumberField;
  label: string;
  title: string;
}[] = [
  { field: "layer", label: "Layer", title: "Higher layers draw on top" },
  {
    field: "marginL",
    label: "Left",
    title: "Left margin. 0 uses the style's margin",
  },
  {
    field: "marginR",
    label: "Right",
    title: "Right margin. 0 uses the style's margin",
  },
  {
    field: "marginV",
    label: "Vert",
    title: "Vertical margin. 0 uses the style's margin",
  },
];
