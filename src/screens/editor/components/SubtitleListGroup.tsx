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
      onInsertBefore={editing.insertSubtitleBefore}
      onInsertAfter={editing.insertSubtitleAfter}
      onDuplicate={(id) =>
        editing.duplicateSubtitles(
          editing.selectedSet.has(id) ? editing.selectedSet : new Set([id]),
        )
      }
      revealRequest={editing.reveal}
      onToggleComment={editing.toggleCommentSelection}
      onSortByTime={editing.sortByTime}
      onSwap={editing.swapSelection}
    />
  </div>
);
