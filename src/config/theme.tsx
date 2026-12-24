import {
  Checkbox,
  CloseButton,
  ColorInput,
  createTheme,
  Group,
  Select,
} from "@mantine/core";
import { Check, ChevronDown, Minus, Pipette, X } from "lucide-react";

export const theme = createTheme({
  // Mantine buttons read their cursor from this variable; "pointer" makes them all show the hand cursor.
  cursorType: "pointer",
  components: {
    Select: Select.extend({
      defaultProps: {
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
        eyeDropperIcon: <Pipette size={16} aria-hidden="true" />,
      },
    }),
    CloseButton: CloseButton.extend({
      defaultProps: { icon: <X size={16} aria-hidden="true" /> },
    }),
  },
});
