import { SubtitleList } from "../../../components/editor/SubtitleList";
import type { SubtitleEditing } from "../hooks/useSubtitleEditing";

type SubtitleListGroupProps = {
  editing: SubtitleEditing;
};

/** Subtitle List group: ordered subtitle rows with selection, reorder and reveal. */
export const SubtitleListGroup = ({ editing }: SubtitleListGroupProps) => (
  <div className="editor-layout-list">
    <SubtitleList
      events={editing.events}
      selectedIds={editing.selectedSet}
      onSelectionChange={editing.setSelectedIds}
      onMove={editing.moveSubtitle}
      revealRequest={editing.reveal}
    />
  </div>
);
