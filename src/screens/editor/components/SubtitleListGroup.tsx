import { useAtomValue } from "jotai";
import { SubtitleList } from "../../../components/editor/SubtitleList";
import { SubtitleListFilter } from "../../../components/editor/SubtitleListFilter";
import { scriptAtom } from "../../../state/script";
import { showListFilterAtom } from "../../../state/subtitleList";
import type { SubtitleEditing } from "../hooks/useSubtitleEditing";

type SubtitleListGroupProps = {
  editing: SubtitleEditing;
};

/** Subtitle List group: filter bar and ordered subtitle rows with selection, reorder and reveal. */
export const SubtitleListGroup = ({ editing }: SubtitleListGroupProps) => {
  const script = useAtomValue(scriptAtom);
  const showFilter = useAtomValue(showListFilterAtom);

  return (
    <div className="editor-layout-list">
      {showFilter && (
        <SubtitleListFilter
          events={editing.events}
          styleNames={script.styles.map((style) => style.Name)}
        />
      )}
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
};
