import {
  Button,
  ColorPicker,
  ColorSwatch,
  Group,
  Popover,
  Stack,
  TextInput,
} from "@mantine/core";
import { Palette } from "lucide-react";
import { useState } from "react";
import { colorTags } from "../../utils/editor/subtitles";

type ColorPopoverProps = {
  disabled: boolean;
  /** Receives the opening and closing override tags for the chosen color. */
  onApply: (open: string, close: string) => void;
};

export const ColorPopover = ({ disabled, onApply }: ColorPopoverProps) => {
  const [color, setColor] = useState("#FFFFFF");
  const [opened, setOpened] = useState(false);

  const applyColor = () => {
    const tags = colorTags(color);
    if (tags) onApply(...tags);
    setOpened(false);
  };

  return (
    <Popover
      opened={opened}
      onChange={setOpened}
      position="bottom-start"
      withArrow
      shadow="md"
      trapFocus
    >
      <Popover.Target>
        <Button
          h={34}
          px={8}
          variant="default"
          disabled={disabled}
          aria-label="Text color"
          onClick={() => setOpened((open) => !open)}
        >
          <Group gap={6} wrap="nowrap">
            <ColorSwatch color={color} size={12} withShadow={false} />
            <Palette size={18} aria-hidden="true" />
          </Group>
        </Button>
      </Popover.Target>
      <Popover.Dropdown>
        <Stack gap="sm">
          <ColorPicker
            format="hex"
            value={color}
            onChange={setColor}
            withPicker
            fullWidth
          />
          <Group gap="xs" wrap="nowrap" align="flex-end">
            <TextInput
              size="xs"
              label="Hex"
              aria-label="Hex color"
              value={color}
              onChange={(e) => setColor(e.currentTarget.value)}
            />
            <Button size="xs" disabled={!colorTags(color)} onClick={applyColor}>
              Apply
            </Button>
          </Group>
        </Stack>
      </Popover.Dropdown>
    </Popover>
  );
};
