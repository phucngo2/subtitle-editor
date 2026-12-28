import { Group, ScrollArea, Stack, type GroupProps } from "@mantine/core";
import type { ReactNode } from "react";

/** Keeps the dialog within the viewport so only the content scrolls, not the whole modal. */
export const DIALOG_MAX_HEIGHT = "min(calc(90dvh - 140px), 560px)";

/** Column holding a dialog's scrollable content and its pinned footer. */
export const DialogLayout = ({ children }: { children: ReactNode }) => (
  <Stack gap={0}>{children}</Stack>
);

/**
 * Scrollable dialog content. It sits under the header, and the scrollbar
 * sits on the modal's right edge.
 */
export const DialogContent = ({ children }: { children: ReactNode }) => (
  <ScrollArea.Autosize mah={DIALOG_MAX_HEIGHT} type="auto" scrollbars="y">
    <Stack gap="md" className="dialog-content">
      {children}
    </Stack>
  </ScrollArea.Autosize>
);

/** Bordered footer row for dialog actions. */
export const DialogFooter = ({
  children,
  justify = "flex-end",
  ...rest
}: GroupProps) => (
  <Group
    className="dialog-footer"
    justify={justify}
    gap="xs"
    wrap="nowrap"
    {...rest}
  >
    {children}
  </Group>
);
