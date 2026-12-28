import { useAtom } from "jotai";
import type { SetStateAction, WritableAtom } from "jotai";
import { RESET } from "jotai/utils";
import { useEffect, useState } from "react";
import { NumberField } from "@/components/NumberField";

type Props = {
  atom: WritableAtom<number, [SetStateAction<number> | typeof RESET], void>;
  label: string;
  description?: string;
  min: number;
  max: number;
  suffix?: string;
};

export const PreferenceNumber = ({
  atom,
  label,
  description,
  min,
  max,
  suffix,
}: Props) => {
  const [value, setValue] = useAtom(atom);
  const [draft, setDraft] = useState<number | string>(value);
  useEffect(() => setDraft(value), [value]);

  return (
    <NumberField
      label={label}
      description={description}
      value={draft}
      onChange={(next) => {
        setDraft(next);
        if (
          typeof next === "number" &&
          Number.isInteger(next) &&
          next >= min &&
          next <= max
        ) {
          setValue(next);
        }
      }}
      onBlur={() => {
        const parsed = Number(draft);
        const next =
          draft === "" || !Number.isFinite(parsed)
            ? value
            : Math.min(max, Math.max(min, Math.round(parsed)));
        setValue(next);
        setDraft(next);
      }}
      min={min}
      max={max}
      suffix={suffix}
      allowDecimal={false}
    />
  );
};
