import type { SubtitleItem } from "@/modules/ass/utils/types";

/** Which subtitles a dialog action applies to. */
export type ScopeMode = "all" | "selected" | "styles";

/**
 * Ids of the subtitles a scoped action applies to. `selection` is the selection taken when the dialog opened and
 * `styleNames` are the styles picked in the Styles mode.
 */
export const scopeIds = (
  events: SubtitleItem[],
  mode: ScopeMode,
  selection: ReadonlySet<string>,
  styleNames: readonly string[],
): Set<string> => {
  if (mode === "selected") return new Set(selection);
  if (mode === "styles") {
    const styles = new Set(styleNames);
    return new Set(
      events.filter((event) => styles.has(event.style)).map((e) => e.id),
    );
  }
  return new Set(events.map((event) => event.id));
};
