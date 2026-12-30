import { SubtitlePanel } from "@/modules/subtitles/components/SubtitlePanel";
import { scriptAtom } from "@/modules/ass/state/script";
import { useAtomValue } from "jotai";
import { useMemo } from "react";
import type { SubtitleEditing } from "@/modules/editor/hooks/useSubtitleEditing";

type TextEditorGroupProps = {
  editing: SubtitleEditing;
};

/** Text Editor group: text, timing and style fields for the active subtitle. */
export const TextEditorGroup = ({ editing }: TextEditorGroupProps) => {
  const script = useAtomValue(scriptAtom);
  const actorNames = useMemo(
    () =>
      [
        ...new Set(script.events.map((event) => event.name).filter(Boolean)),
      ].sort((a, b) => a.localeCompare(b)),
    [script.events],
  );

  return (
    <div className="editor-layout-panel">
      <SubtitlePanel
        item={editing.activeItem}
        styleNames={script.styles.map((style) => style.Name)}
        selectedStyle={editing.selectedStyle}
        onStyleChange={editing.setStyleForSelection}
        onChange={editing.patchActive}
        onSelectionChange={editing.patchSelection}
        actorNames={actorNames}
        onStepSelection={editing.stepSelection}
        onInsertFollowing={editing.insertFollowingSubtitle}
      />
    </div>
  );
};
