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
