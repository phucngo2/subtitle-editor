import { MultiSelect, SegmentedControl, Stack } from "@mantine/core";
import { useAtomValue } from "jotai";
import { useMemo, useState } from "react";
import { scriptAtom } from "@/modules/ass/state/script";
import type { SubtitleItem } from "@/modules/ass/utils/types";
import { type ScopeMode, scopeIds } from "@/helpers/scope";

/**
 * Scope state for a dialog action. The selection is fixed at open, because the dialog can change the selection
 * (for example, Find selects matches).
 */
export const useScope = (events: SubtitleItem[], selectedIds: string[]) => {
  const script = useAtomValue(scriptAtom);
  const [selectionScope] = useState(() => new Set(selectedIds));
  const [mode, setMode] = useState<ScopeMode>(
    selectedIds.length > 0 ? "selected" : "all",
  );
  const [styleNames, setStyleNames] = useState<string[]>([]);

  const styleOptions = useMemo(
    () => script.styles.map((style) => style.Name).filter((name) => !!name),
    [script.styles],
  );
  const ids = useMemo(
    () => scopeIds(events, mode, selectionScope, styleNames),
    [events, mode, selectionScope, styleNames],
  );

  return {
    mode,
    setMode,
    styleNames,
    setStyleNames,
    styleOptions,
    selectionCount: selectionScope.size,
    ids,
  };
};

type ScopeFieldProps = ReturnType<typeof useScope>;

/** Scope picker shared by the Find, Time Shift, Lead In/Out, and Export Text dialogs. */
export const ScopeField = ({
  mode,
  setMode,
  styleNames,
  setStyleNames,
  styleOptions,
  selectionCount,
}: ScopeFieldProps) => (
  <Stack gap="sm">
    <SegmentedControl
      fullWidth
      value={mode}
      onChange={(value) => setMode(value as ScopeMode)}
      data={[
        { value: "all", label: "All" },
        {
          value: "selected",
          label: "Selected",
          disabled: selectionCount === 0,
        },
        { value: "styles", label: "Styles" },
      ]}
    />
    {mode === "styles" && (
      <MultiSelect
        data={styleOptions}
        value={styleNames}
        onChange={setStyleNames}
        placeholder="Choose one or more styles"
        aria-label="Styles"
        searchable
      />
    )}
  </Stack>
);
