import {
  ActionIcon,
  Autocomplete,
  Button,
  Checkbox,
  CloseButton,
  ColorInput,
  createTheme,
  Group,
  InputWrapper,
  MultiSelect,
  NumberInput,
  PasswordInput,
  Select,
  SegmentedControl,
  Switch,
  Textarea,
  TextInput,
} from "@mantine/core";
import { Check, ChevronDown, Minus, Pipette, X } from "lucide-react";
import type { ControlSize } from "@/state/controlSize";

// Every input and button shares one size so fields and buttons line up across dialogs and panels.
// Icon buttons step up one size so they never shrink below the tap-friendly 36px.
const CONTROL_SIZES: Record<ControlSize, string> = {
  default: "xs",
  large: "sm",
};
const ICON_SIZES: Record<ControlSize, string> = {
  default: "md",
  large: "lg",
};

/** Builds the app theme. Text size scales every rem value through Mantine's `scale`. */
export const createAppTheme = (
  controlSize: ControlSize,
  textSize: number = 100,
) => {
  const COMPACT_SIZE = { size: CONTROL_SIZES[controlSize] };
  const ICON_SIZE = { size: ICON_SIZES[controlSize] };

  return createTheme({
    // Mantine buttons read their cursor from this variable; "pointer" makes them all show the hand cursor.
    cursorType: "pointer",
    // Shade 6 of the primary blue gives white button text only 3.5:1 contrast, so the light scheme uses shade 8.
    primaryShade: { light: 8, dark: 8 },
    scale: textSize / 100,
    components: {
      Button: Button.extend({ defaultProps: COMPACT_SIZE }),
      ActionIcon: ActionIcon.extend({ defaultProps: ICON_SIZE }),
      SegmentedControl: SegmentedControl.extend({ defaultProps: COMPACT_SIZE }),
      Switch: Switch.extend({ defaultProps: COMPACT_SIZE }),
      TextInput: TextInput.extend({ defaultProps: COMPACT_SIZE }),
      // Bare wrappers (such as the Comment switch's label) match the labels of the inputs beside them.
      InputWrapper: InputWrapper.extend({ defaultProps: COMPACT_SIZE }),
      NumberInput: NumberInput.extend({ defaultProps: COMPACT_SIZE }),
      PasswordInput: PasswordInput.extend({ defaultProps: COMPACT_SIZE }),
      Textarea: Textarea.extend({ defaultProps: COMPACT_SIZE }),
      MultiSelect: MultiSelect.extend({ defaultProps: COMPACT_SIZE }),
      Autocomplete: Autocomplete.extend({ defaultProps: COMPACT_SIZE }),
      Select: Select.extend({
        defaultProps: {
          ...COMPACT_SIZE,
          rightSection: <ChevronDown size={16} aria-hidden="true" />,
          rightSectionPointerEvents: "none",
          withCheckIcon: false,
          renderOption: ({ option, checked }) => (
            <Group gap="xs" wrap="nowrap">
              <Check
                size={14}
                aria-hidden="true"
                style={{
                  visibility: checked ? "visible" : "hidden",
                  flexShrink: 0,
                }}
              />
              <span>{option.label}</span>
            </Group>
          ),
        },
      }),
      Checkbox: Checkbox.extend({
        defaultProps: {
          icon: ({ indeterminate, ...props }) =>
            indeterminate ? <Minus {...props} /> : <Check {...props} />,
        },
      }),
      ColorInput: ColorInput.extend({
        defaultProps: {
          ...COMPACT_SIZE,
          eyeDropperIcon: <Pipette size={16} aria-hidden="true" />,
        },
      }),
      CloseButton: CloseButton.extend({
        defaultProps: { icon: <X size={16} aria-hidden="true" /> },
      }),
    },
  });
};

/** The theme at the default control size. The app builds its own from the saved setting. */
export const theme = createAppTheme("default");
