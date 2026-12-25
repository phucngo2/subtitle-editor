import { Tooltip } from "@mantine/core";
import { type ReactNode } from "react";
import { TooltipLabel } from "../TooltipLabel";

/** Wraps a control in a tooltip; the span keeps the tooltip anchor from breaking flex layout. */
export const Hint = ({
  label,
  shortcut,
  className,
  children,
}: {
  label: string;
  shortcut?: string;
  className?: string;
  children: ReactNode;
}) => (
  <Tooltip
    label={<TooltipLabel label={label} shortcut={shortcut} />}
    withArrow
    events={{ hover: true, focus: true, touch: false }}
  >
    <span className={`icon-button-tooltip ${className ?? ""}`}>{children}</span>
  </Tooltip>
);
