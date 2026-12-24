import { ActionIcon, Tooltip, type ActionIconProps } from "@mantine/core";
import type { LucideIcon } from "lucide-react";

type IconButtonProps = {
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  disabled?: boolean;
  color?: string;
  variant?: ActionIconProps["variant"];
  pressed?: boolean;
};

export const IconButton = ({
  label,
  icon: Icon,
  onClick,
  disabled,
  color,
  variant = "default",
  pressed,
}: IconButtonProps) => (
  <Tooltip
    label={label}
    withArrow
    events={{ hover: true, focus: true, touch: false }}
  >
    <span className="icon-button-tooltip">
      <ActionIcon
        size="lg"
        variant={variant}
        color={color}
        disabled={disabled}
        onClick={onClick}
        aria-label={label}
        aria-pressed={pressed}
      >
        <Icon size={18} aria-hidden="true" />
      </ActionIcon>
    </span>
  </Tooltip>
);
