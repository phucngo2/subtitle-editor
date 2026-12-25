import {
  Alert,
  Checkbox,
  ColorInput,
  Fieldset,
  Flex,
  Group,
  Radio,
  Select,
  SimpleGrid,
  Stack,
  TextInput,
} from "@mantine/core";
import { useEffect, useState } from "react";
import { Bold, Italic, Strikethrough, Underline } from "lucide-react";
import { IconButton } from "../IconButton";
import { NumberField } from "../NumberField";
import { FONT_FAMILIES } from "../../config/fonts";
import type { AssStyle } from "../../utils/ass/types";
import { assColorToHex, hexToAssColor } from "../../utils/ass/styles";

const numericFields = [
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

const colorFields = [
  { key: "PrimaryColour", label: "Text color" },
  { key: "SecondaryColour", label: "Secondary color" },
  { key: "OutlineColour", label: "Outline color" },
  { key: "BackColour", label: "Shadow / box color" },
];

const alignmentOptions = [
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

// ASS numpad layout: top row 7-9, middle 4-6, bottom 1-3.
const ALIGNMENT_GRID = ["7", "8", "9", "4", "5", "6", "1", "2", "3"];

type StyleFormProps = {
  initial: AssStyle;
  fontFamilies: string[];
  onSave: (style: AssStyle) => void;
  onDraftChange: (style: AssStyle) => void;
};

export const STYLE_FORM_ID = "style-form";

const STYLE_TOGGLES = [
  { key: "Bold", label: "Bold", icon: Bold },
  { key: "Italic", label: "Italic", icon: Italic },
  { key: "Underline", label: "Underline", icon: Underline },
  { key: "StrikeOut", label: "Strikeout", icon: Strikethrough },
] as const;

export const StyleForm = ({
  initial,
  fontFamilies,
  onSave,
  onDraftChange,
}: StyleFormProps) => {
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    onDraftChange(draft);
  }, [draft, onDraftChange]);
  const update = (key: string, value: string) =>
    setDraft((previous) => ({ ...previous, [key]: value }));
  const renderNumberFields = (keys: string[]) =>
    numericFields
      .filter((field) => keys.includes(field.key))
      .map(({ key, label, min, max }) => (
        <NumberField
          key={key}
          label={label}
          min={min}
          max={max}
          clampBehavior="none"
          value={draft[key]}
          allowDecimal={
            !["MarginL", "MarginR", "MarginV", "Encoding"].includes(key)
          }
          onChange={(value) => update(key, String(value))}
        />
      ));
  const submit = () => {
    try {
      if (!draft.Fontname?.trim()) throw new Error("Enter a font family.");
      for (const field of numericFields) {
        const value = Number(draft[field.key]);
        if (
          !draft[field.key]?.trim() ||
          !Number.isFinite(value) ||
          value < field.min ||
          value > field.max
        ) {
          throw new Error(
            `${field.label} must be between ${field.min} and ${field.max}.`,
          );
        }
        if (
          ["MarginL", "MarginR", "MarginV", "Encoding"].includes(field.key) &&
          !Number.isInteger(value)
        ) {
          throw new Error(`${field.label} must be a whole number.`);
        }
      }
      for (const field of colorFields) assColorToHex(draft[field.key]);
      if (!alignmentOptions.some((option) => option.value === draft.Alignment))
        throw new Error("Choose an alignment.");
      if (!["1", "3"].includes(draft.BorderStyle))
        throw new Error("Choose a border style.");
      onSave(draft);
      setError(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  };
  return (
    <form
      id={STYLE_FORM_ID}
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <Stack gap="md">
        {error && (
          <Alert color="red" role="alert">
            {error}
          </Alert>
        )}
        <Fieldset legend="Typography">
          <Stack gap="md">
            <Group align="flex-end" gap="xs" wrap="nowrap">
              <TextInput
                label="Style name"
                style={{ flex: 1, minWidth: 0 }}
                value={draft.Name}
                onChange={(event) => update("Name", event.currentTarget.value)}
              />
              <Group gap="xs" wrap="nowrap">
                {STYLE_TOGGLES.map(({ key, label, icon }) => {
                  const checked = Number(draft[key]) !== 0;
                  return (
                    <IconButton
                      key={key}
                      label={label}
                      icon={icon}
                      pressed={checked}
                      variant={checked ? "filled" : "default"}
                      onClick={() => update(key, checked ? "0" : "-1")}
                    />
                  );
                })}
              </Group>
            </Group>
            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              <Select
                label="Font family"
                searchable
                allowDeselect={false}
                nothingFoundMessage="No matching fonts"
                data={[
                  ...new Set([
                    ...FONT_FAMILIES,
                    ...fontFamilies,
                    initial.Fontname,
                  ]),
                ]
                  .filter(Boolean)
                  .sort((a, b) => a.localeCompare(b))}
                value={draft.Fontname}
                onChange={(value) => {
                  if (value) update("Fontname", value);
                }}
              />
              {renderNumberFields(["Fontsize"])}
            </SimpleGrid>
          </Stack>
        </Fieldset>
        <Fieldset legend="Colors">
          <SimpleGrid cols={{ base: 1, sm: 2 }}>
            {colorFields.map(({ key, label }) => {
              const valid = /^&H[0-9a-f]{8}&?$/i.test(draft[key]);
              return (
                <ColorInput
                  key={key}
                  label={label}
                  format="hexa"
                  value={valid ? assColorToHex(draft[key]) : draft[key]}
                  error={
                    !valid ? "Use #RRGGBBAA, including opacity." : undefined
                  }
                  onChange={(value) => {
                    update(
                      key,
                      /^#[0-9a-f]{8}$/i.test(value)
                        ? hexToAssColor(value)
                        : value,
                    );
                  }}
                />
              );
            })}
          </SimpleGrid>
        </Fieldset>
        <Fieldset legend="Effects">
          <SimpleGrid cols={{ base: 2, sm: 3 }}>
            {renderNumberFields(["Outline", "Shadow"])}
            <Flex align="flex-end" h="100%">
              <Flex align="center" h={36}>
                <Checkbox
                  label="Opaque box"
                  checked={draft.BorderStyle === "3"}
                  onChange={(event) =>
                    update(
                      "BorderStyle",
                      event.currentTarget.checked ? "3" : "1",
                    )
                  }
                />
              </Flex>
            </Flex>
          </SimpleGrid>
        </Fieldset>
        <Fieldset legend="Position">
          <Stack gap="md">
            <SimpleGrid cols={{ base: 2, sm: 3 }}>
              {renderNumberFields(["MarginL", "MarginR", "MarginV"])}
            </SimpleGrid>
            <Radio.Group
              label="Alignment"
              value={draft.Alignment}
              onChange={(value) => update("Alignment", value)}
            >
              <SimpleGrid cols={3} mt="xs" maw={240}>
                {ALIGNMENT_GRID.map((value) => (
                  <Radio
                    key={value}
                    value={value}
                    label={value}
                    aria-label={alignmentOptions[Number(value) - 1].label}
                  />
                ))}
              </SimpleGrid>
            </Radio.Group>
          </Stack>
        </Fieldset>
        <Fieldset legend="Miscellaneous">
          <SimpleGrid cols={{ base: 2, sm: 3 }}>
            {renderNumberFields([
              "ScaleX",
              "ScaleY",
              "Angle",
              "Spacing",
              "Encoding",
            ])}
          </SimpleGrid>
        </Fieldset>
      </Stack>
    </form>
  );
};
