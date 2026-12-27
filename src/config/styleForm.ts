export type NumericStyleField = {
  key: string;
  label: string;
  min: number;
  max: number;
};

export const NUMERIC_STYLE_FIELDS: readonly NumericStyleField[] = [
  { key: "Fontsize", label: "Font size", min: 1, max: 1000 },
  { key: "Outline", label: "Outline width", min: 0, max: 100 },
  { key: "Shadow", label: "Shadow distance", min: 0, max: 100 },
  { key: "ScaleX", label: "Horizontal scale (%)", min: 1, max: 1000 },
  { key: "ScaleY", label: "Vertical scale (%)", min: 1, max: 1000 },
  { key: "Spacing", label: "Letter spacing", min: -100, max: 100 },
  { key: "Angle", label: "Rotation (degrees)", min: -360, max: 360 },
  { key: "MarginL", label: "Left margin", min: 0, max: 10000 },
  { key: "MarginR", label: "Right margin", min: 0, max: 10000 },
  { key: "MarginV", label: "Vertical margin", min: 0, max: 10000 },
  { key: "Encoding", label: "Font encoding", min: 0, max: 255 },
];

/** Numeric style fields that must be whole numbers. */
export const INTEGER_STYLE_KEYS: readonly string[] = [
  "MarginL",
  "MarginR",
  "MarginV",
  "Encoding",
];

export const COLOR_STYLE_FIELDS = [
  { key: "PrimaryColour", label: "Text color" },
  { key: "SecondaryColour", label: "Secondary color" },
  { key: "OutlineColour", label: "Outline color" },
  { key: "BackColour", label: "Shadow / box color" },
] as const;

export const ALIGNMENT_OPTIONS = [
  "Bottom left",
  "Bottom centre",
  "Bottom right",
  "Middle left",
  "Middle centre",
  "Middle right",
  "Top left",
  "Top centre",
  "Top right",
].map((label, index) => ({ value: String(index + 1), label }));

/** ASS numpad layout: top row 7-9, middle 4-6, bottom 1-3. */
export const ALIGNMENT_GRID = ["7", "8", "9", "4", "5", "6", "1", "2", "3"];
