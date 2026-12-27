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
import { useForm, type UseFormReturnType } from "@mantine/form";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Bold, Italic, Strikethrough, Underline } from "lucide-react";
import { IconButton } from "../IconButton";
import { NumberField } from "../NumberField";
import { FONT_FAMILIES } from "../../config/fonts";
import type { AssStyle } from "../../utils/ass/types";
import { assColorToHex, hexToAssColor } from "../../utils/ass/styles";
import {
  ALIGNMENT_GRID,
  ALIGNMENT_OPTIONS,
  COLOR_STYLE_FIELDS,
  INTEGER_STYLE_KEYS,
  NUMERIC_STYLE_FIELDS,
  type NumericStyleField,
} from "../../config/styleForm";

type StyleFormProps = {
  initial: AssStyle;
  fontFamilies: string[];
  onSave: (style: AssStyle) => void;
  onDraftChange: (style: AssStyle) => void;
};

type StyleFormInstance = UseFormReturnType<AssStyle>;

export const STYLE_FORM_ID = "style-form";

const STYLE_TOGGLES = [
  { key: "Bold", label: "Bold", icon: Bold },
  { key: "Italic", label: "Italic", icon: Italic },
  { key: "Underline", label: "Underline", icon: Underline },
  { key: "StrikeOut", label: "Strikeout", icon: Strikethrough },
] as const;

const numericError = (
  { key, label, min, max }: NumericStyleField,
  value: string,
) => {
  const number = Number(value);
  if (!value.trim() || !Number.isFinite(number) || number < min || number > max)
    return `${label} must be between ${min} and ${max}.`;
  if (INTEGER_STYLE_KEYS.includes(key) && !Number.isInteger(number))
    return `${label} must be a whole number.`;
  return undefined;
};

const validateStyle = (values: AssStyle) => {
  const errors: Record<string, string> = {};
  if (!values.Fontname?.trim()) errors.Fontname = "Enter a font family.";
  for (const field of NUMERIC_STYLE_FIELDS) {
    const message = numericError(field, values[field.key]);
    if (message) errors[field.key] = message;
  }
  for (const field of COLOR_STYLE_FIELDS) {
    try {
      assColorToHex(values[field.key]);
    } catch (reason) {
      errors[field.key] =
        reason instanceof Error ? reason.message : String(reason);
    }
  }
  if (!ALIGNMENT_OPTIONS.some((option) => option.value === values.Alignment))
    errors.Alignment = "Choose an alignment.";
  if (!["1", "3"].includes(values.BorderStyle))
    errors.BorderStyle = "Choose a border style.";
  return errors;
};

/** Sets a value and clears its error, re-rendering the form only if an error existed. */
const setStyleValue = (form: StyleFormInstance, key: string, value: string) => {
  form.setFieldValue(key, value, { forceUpdate: false });
  if (form.errors[key]) form.clearFieldError(key);
};

// Each field below subscribes to its own value, so typing re-renders only that field.

const NumberFormField = ({
  form,
  field,
}: {
  form: StyleFormInstance;
  field: NumericStyleField;
}) => {
  const value = form.useWatchValue(field.key);
  return (
    <NumberField
      label={field.label}
      min={field.min}
      max={field.max}
      clampBehavior="none"
      value={value}
      allowDecimal={!INTEGER_STYLE_KEYS.includes(field.key)}
      error={form.errors[field.key]}
      onChange={(next) => setStyleValue(form, field.key, String(next))}
    />
  );
};

const ColorFormField = ({
  form,
  field,
}: {
  form: StyleFormInstance;
  field: (typeof COLOR_STYLE_FIELDS)[number];
}) => {
  const value = form.useWatchValue(field.key);
  const valid = /^&H[0-9a-f]{8}&?$/i.test(value);
  return (
    <ColorInput
      label={field.label}
      format="hexa"
      value={valid ? assColorToHex(value) : value}
      error={
        !valid ? "Use #RRGGBBAA, including opacity." : form.errors[field.key]
      }
      onChange={(next) =>
        setStyleValue(
          form,
          field.key,
          /^#[0-9a-f]{8}$/i.test(next) ? hexToAssColor(next) : next,
        )
      }
    />
  );
};

const StyleToggle = ({
  form,
  toggle,
}: {
  form: StyleFormInstance;
  toggle: (typeof STYLE_TOGGLES)[number];
}) => {
  const value = form.useWatchValue(toggle.key);
  const checked = Number(value) !== 0;
  return (
    <IconButton
      label={toggle.label}
      icon={toggle.icon}
      pressed={checked}
      variant={checked ? "filled" : "default"}
      onClick={() => setStyleValue(form, toggle.key, checked ? "0" : "-1")}
    />
  );
};

const FontFamilyField = ({
  form,
  options,
}: {
  form: StyleFormInstance;
  options: string[];
}) => {
  const value = form.useWatchValue("Fontname");
  return (
    <Select
      label="Font family"
      searchable
      allowDeselect={false}
      nothingFoundMessage="No matching fonts"
      data={options}
      value={value}
      error={form.errors.Fontname}
      onChange={(next) => {
        if (next) setStyleValue(form, "Fontname", next);
      }}
    />
  );
};

const OpaqueBoxField = ({ form }: { form: StyleFormInstance }) => {
  const value = form.useWatchValue("BorderStyle");
  return (
    <Checkbox
      label="Opaque box"
      checked={value === "3"}
      onChange={(event) =>
        setStyleValue(
          form,
          "BorderStyle",
          event.currentTarget.checked ? "3" : "1",
        )
      }
    />
  );
};

const AlignmentField = ({ form }: { form: StyleFormInstance }) => {
  const value = form.useWatchValue("Alignment");
  return (
    <Radio.Group
      label="Alignment"
      value={value}
      error={form.errors.Alignment}
      onChange={(next) => setStyleValue(form, "Alignment", next)}
    >
      <SimpleGrid cols={3} mt="xs" maw={240}>
        {ALIGNMENT_GRID.map((alignment) => (
          <Radio
            key={alignment}
            value={alignment}
            label={alignment}
            aria-label={ALIGNMENT_OPTIONS[Number(alignment) - 1].label}
          />
        ))}
      </SimpleGrid>
    </Radio.Group>
  );
};

export const StyleForm = memo(
  ({ initial, fontFamilies, onSave, onDraftChange }: StyleFormProps) => {
    const [saveError, setSaveError] = useState<string | null>(null);
    // Tracks whether an error is shown, so editing does not re-render the form.
    const saveErrorShown = useRef(false);
    const showSaveError = (message: string) => {
      saveErrorShown.current = true;
      setSaveError(message);
    };
    const clearSaveError = () => {
      if (!saveErrorShown.current) return;
      saveErrorShown.current = false;
      setSaveError(null);
    };
    const form = useForm<AssStyle>({
      mode: "uncontrolled",
      initialValues: initial,
      validate: validateStyle,
      onValuesChange: (values) => {
        onDraftChange({ ...values });
        clearSaveError();
      },
    });
    useEffect(() => {
      onDraftChange(initial);
    }, [initial, onDraftChange]);

    const fontOptions = useMemo(
      () =>
        [...new Set([...FONT_FAMILIES, ...fontFamilies, initial.Fontname])]
          .filter(Boolean)
          .sort((a, b) => a.localeCompare(b)),
      [fontFamilies, initial.Fontname],
    );

    const renderNumberFields = (keys: string[]) =>
      NUMERIC_STYLE_FIELDS.filter((field) => keys.includes(field.key)).map(
        (field) => (
          <NumberFormField key={field.key} form={form} field={field} />
        ),
      );

    return (
      <form
        id={STYLE_FORM_ID}
        onSubmit={form.onSubmit(
          (values) => {
            try {
              onSave(values);
            } catch (reason) {
              showSaveError(
                reason instanceof Error ? reason.message : String(reason),
              );
            }
          },
          (errors) => {
            showSaveError(
              String(Object.values(errors)[0] ?? "Check the fields."),
            );
          },
        )}
      >
        <Stack gap="md">
          {saveError && (
            <Alert color="red" role="alert">
              {saveError}
            </Alert>
          )}
          <Fieldset legend="Typography">
            <Stack gap="md">
              <Group align="flex-end" gap="xs" wrap="nowrap">
                <TextInput
                  label="Style name"
                  style={{ flex: 1, minWidth: 0 }}
                  {...form.getInputProps("Name")}
                />
                <Group gap="xs" wrap="nowrap">
                  {STYLE_TOGGLES.map((toggle) => (
                    <StyleToggle key={toggle.key} form={form} toggle={toggle} />
                  ))}
                </Group>
              </Group>
              <SimpleGrid cols={{ base: 1, sm: 2 }}>
                <FontFamilyField form={form} options={fontOptions} />
                {renderNumberFields(["Fontsize"])}
              </SimpleGrid>
            </Stack>
          </Fieldset>
          <Fieldset legend="Colors">
            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              {COLOR_STYLE_FIELDS.map((field) => (
                <ColorFormField key={field.key} form={form} field={field} />
              ))}
            </SimpleGrid>
          </Fieldset>
          <Fieldset legend="Effects">
            <SimpleGrid cols={{ base: 2, sm: 3 }}>
              {renderNumberFields(["Outline", "Shadow"])}
              <Flex align="flex-end" h="100%">
                <Flex align="center" h={30}>
                  <OpaqueBoxField form={form} />
                </Flex>
              </Flex>
            </SimpleGrid>
          </Fieldset>
          <Fieldset legend="Position">
            <Stack gap="md">
              <SimpleGrid cols={{ base: 2, sm: 3 }}>
                {renderNumberFields(["MarginL", "MarginR", "MarginV"])}
              </SimpleGrid>
              <AlignmentField form={form} />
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
  },
);
