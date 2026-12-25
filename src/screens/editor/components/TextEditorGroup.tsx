import { SubtitlePanel } from "../../../components/editor/SubtitlePanel";
import { scriptAtom } from "../../../state/script";
import { useAtomValue } from "jotai";
import type { SubtitleEditing } from "../hooks/useSubtitleEditing";

type TextEditorGroupProps = {
  editing: SubtitleEditing;
};

/** Text Editor group: text, timing and style fields for the active subtitle. */
export const TextEditorGroup = ({ editing }: TextEditorGroupProps) => {
  const script = useAtomValue(scriptAtom);

  return (
    <div className="editor-layout-panel">
      <SubtitlePanel
        item={editing.activeItem}
        styleNames={script.styles.map((style) => style.Name)}
        totalCharacters={editing.totalCharacters}
        selectedStyle={editing.selectedStyle}
        onStyleChange={editing.setStyleForSelection}
        onChange={editing.patchActive}
      />
    </div>
  );
};
