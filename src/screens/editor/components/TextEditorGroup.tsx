import { SubtitlePanel } from "../../../components/editor/SubtitlePanel";
import { scriptAtom } from "../../../state/script";
import { useAtomValue } from "jotai";
import type { SubtitleEditing } from "../hooks/useSubtitleEditing";
import type { Karaoke } from "../hooks/useKaraoke";

type TextEditorGroupProps = {
  editing: SubtitleEditing;
  karaoke?: Karaoke;
};

/** Text Editor group: text, timing and style fields for the active subtitle. */
export const TextEditorGroup = ({ editing, karaoke }: TextEditorGroupProps) => {
  const script = useAtomValue(scriptAtom);

  return (
    <div className="editor-layout-panel">
      <SubtitlePanel
        item={editing.activeItem}
        styleNames={script.styles.map((style) => style.Name)}
        selectedStyle={editing.selectedStyle}
        onStyleChange={editing.setStyleForSelection}
        onChange={editing.patchActive}
        onStepSelection={editing.stepSelection}
        karaoke={karaoke}
      />
    </div>
  );
};
