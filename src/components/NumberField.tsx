import {
  NumberInput,
  UnstyledButton,
  type NumberInputHandlers,
  type NumberInputProps,
} from "@mantine/core";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useRef } from "react";

export const NumberField = (
  props: Omit<NumberInputProps, "handlersRef" | "rightSection">,
) => {
  const handlers = useRef<NumberInputHandlers | undefined>(undefined);
  const value = Number(props.value);
  const disabled = props.disabled || props.readOnly;
  return (
    <NumberInput
      {...props}
      handlersRef={handlers}
      rightSectionPointerEvents="all"
      rightSection={
        props.hideControls ? undefined : (
          <div className="number-field-controls">
            <UnstyledButton
              type="button"
              aria-label="Increase value"
              tabIndex={-1}
              disabled={
                disabled || (props.max !== undefined && value >= props.max)
              }
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => handlers.current?.increment()}
            >
              <ChevronUp size={12} aria-hidden="true" />
            </UnstyledButton>
            <UnstyledButton
              type="button"
              aria-label="Decrease value"
              tabIndex={-1}
              disabled={
                disabled || (props.min !== undefined && value <= props.min)
              }
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => handlers.current?.decrement()}
            >
              <ChevronDown size={12} aria-hidden="true" />
            </UnstyledButton>
          </div>
        )
      }
    />
  );
};
