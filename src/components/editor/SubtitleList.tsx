import { useEffect, useMemo, useRef, useState } from "react";
import { Virtuoso, type VirtuosoHandle } from "react-virtuoso";
import type { SubtitleItem } from "../../utils/ass/types";
import { formatAssTime } from "../../utils/ass/ass";
import { plainSubtitleText } from "../../utils/editor/subtitles";

type SubtitleListProps = {
  events: SubtitleItem[];
  selectedIds: Set<string>;
  onSelect: (id: string, additive: boolean) => void;
  onMove: (from: number, to: number) => void;
  /** Scrolls the row with this id into view. A new object is needed for each request. */
  revealRequest?: { id: string } | null;
};

type RowContext = {
  events: SubtitleItem[];
  selectedIds: Set<string>;
  dropIndex: number | null;
  onSelect: SubtitleListProps["onSelect"];
  onDragStart: (id: string) => void;
  onDragOverIndex: (index: number) => void;
  onDragLeave: () => void;
  onDrop: (index: number) => void;
  onDragEnd: () => void;
};

/** Only the visible rows are mounted, so large scripts stay responsive. */
export const SubtitleList = ({ events, selectedIds, onSelect, onMove, revealRequest }: SubtitleListProps) => {
  const dragId = useRef<string | null>(null);
  const listRef = useRef<VirtuosoHandle>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);

  useEffect(() => {
    if (!revealRequest) return;
    const index = events.findIndex((event) => event.id === revealRequest.id);
    if (index !== -1) listRef.current?.scrollIntoView({ index, behavior: "auto" });
    // Only a new request object should scroll, not every change to the events.
  }, [revealRequest]);

  // Virtuoso re-renders visible rows only when this context changes.
  const context = useMemo<RowContext>(
    () => ({
      events,
      selectedIds,
      dropIndex,
      onSelect,
      onDragStart: (id) => {
        dragId.current = id;
      },
      onDragOverIndex: (index) => {
        if (dragId.current !== null) setDropIndex(index);
      },
      onDragLeave: () => setDropIndex(null),
      onDrop: (index) => {
        const id = dragId.current;
        dragId.current = null;
        setDropIndex(null);
        if (id === null) return;
        const from = events.findIndex((event) => event.id === id);
        if (from !== -1 && from !== index) onMove(from, index);
      },
      onDragEnd: () => {
        dragId.current = null;
        setDropIndex(null);
      },
    }),
    [events, selectedIds, dropIndex, onSelect, onMove],
  );

  if (events.length === 0) {
    return (
      <div className="subtitle-list">
        <div className="subtitle-list-empty">No subtitles yet. Click Add to create one.</div>
      </div>
    );
  }

  return (
    <div className="subtitle-list" role="listbox" aria-multiselectable>
      <Virtuoso
        ref={listRef}
        data={events}
        context={context}
        computeItemKey={(_, item) => item.id}
        itemContent={(index, item, ctx) => <SubtitleRow index={index} item={item} ctx={ctx} />}
      />
    </div>
  );
};

const SubtitleRow = ({ index, item, ctx }: { index: number; item: SubtitleItem; ctx: RowContext }) => {
  const selected = ctx.selectedIds.has(item.id);
  return (
    <div
      role="option"
      aria-selected={selected}
      className={["subtitle-row", selected ? "selected" : "", ctx.dropIndex === index ? "drop-target" : ""].join(" ")}
      draggable
      onDragStart={(e) => {
        ctx.onDragStart(item.id);
        e.dataTransfer.effectAllowed = "move";
      }}
      onDragOver={(e) => {
        e.preventDefault();
        ctx.onDragOverIndex(index);
      }}
      onDragLeave={ctx.onDragLeave}
      onDrop={(e) => {
        e.preventDefault();
        ctx.onDrop(index);
      }}
      onDragEnd={ctx.onDragEnd}
      onClick={(e) => ctx.onSelect(item.id, e.ctrlKey || e.metaKey || e.shiftKey)}
    >
      <span className="subtitle-row-index">{index + 1}</span>
      <span className="subtitle-row-time">
        {formatAssTime(item.start).slice(0, -3)} → {formatAssTime(item.end).slice(0, -3)}
      </span>
      <span className="subtitle-row-style">{item.style}</span>
      <span className="subtitle-row-text">{plainSubtitleText(item.text) || "(empty)"}</span>
    </div>
  );
};
