import { TextInput } from "@mantine/core";
import { useEffect, useState } from "react";
import { formatAssTimeMs, parseAssTime } from "../../utils/ass/ass";

export const TIME_FIELD_WIDTH = 136;

type TimeFieldProps = {
  label: string;
  ms: number;
  disabled: boolean;
  onCommit: (ms: number) => void;
};

/** Editable H:MM:SS.cc field. Invalid input is reverted on commit. */
export const TimeField = ({
  label,
  ms,
  disabled,
  onCommit,
}: TimeFieldProps) => {
  const formatted = formatAssTimeMs(ms);
  const [draft, setDraft] = useState(formatted);
  const [error, setError] = useState(false);

  // Follow external changes (for example, dragging on the waveform).
  useEffect(() => {
    setDraft(formatted);
    setError(false);
  }, [formatted]);

  const commit = () => {
    try {
      const value = parseAssTime(draft);
      onCommit(value);
      setDraft(formatAssTimeMs(value));
      setError(false);
    } catch {
      setError(true);
      setDraft(formatted);
    }
  };

  return (
    <TextInput
      label={label}
      size="xs"
      w={TIME_FIELD_WIDTH}
      disabled={disabled}
      value={draft}
      error={error ? "Use H:MM:SS.cc" : undefined}
      // Only digits, ":" and "." can be typed; full validation still happens on commit.
      onChange={(e) => setDraft(e.currentTarget.value.replace(/[^0-9:.]/g, ""))}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit();
      }}
    />
  );
};
