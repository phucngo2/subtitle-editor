import { ActionIcon, Tooltip, type ActionIconProps } from "@mantine/core";
import type { LucideIcon } from "lucide-react";

/** Tooltip content: the action name, followed by its hotkey when one is bound. */
export const TooltipLabel = ({
  label,
  shortcut,
}: {
  label: string;
  shortcut?: string;
}) =>
  shortcut ? (
    <>
      {label}
      <span className="tooltip-shortcut">{shortcut}</span>
    </>
  ) : (
    label
  );

type IconButtonProps = {
  label: string;
  /** Hotkey shown in the tooltip, e.g. "Ctrl/Cmd + Z". */
  shortcut?: string;
  icon: LucideIcon;
  onClick: () => void;
  disabled?: boolean;
  color?: string;
  variant?: ActionIconProps["variant"];
  pressed?: boolean;
};

export const IconButton = ({
  label,
  shortcut,
  icon: Icon,
  onClick,
  disabled,
  color,
  variant = "default",
  pressed,
}: IconButtonProps) => (
  <Tooltip
    label={<TooltipLabel label={label} shortcut={shortcut} />}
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
