import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { Virtuoso, type VirtuosoHandle } from "react-virtuoso";
import { GripVertical } from "lucide-react";
import type { SubtitleItem } from "../../utils/ass/types";
import { formatAssTimeMs } from "../../utils/ass/ass";
import {
  CPS_DANGER,
  CPS_WARNING,
  plainSubtitleText,
  selectSubtitleRange,
  subtitleCharsPerSecond,
  visibleCharCount,
} from "../../utils/editor/subtitles";

type SubtitleListProps = {
  events: SubtitleItem[];
  selectedIds: Set<string>;
  onSelectionChange: (ids: string[]) => void;
  onMove: (from: number, to: number) => void;
  /** Scrolls the row with this id into view. A new object is needed for each request. */
  revealRequest?: { id: string } | null;
};

type RowContext = {
  events: SubtitleItem[];
  selectedIds: Set<string>;
  dropIndex: number | null;
  onSelectionStart: (id: string, event: ReactPointerEvent) => void;
  onDragStart: (id: string) => void;
  onDragOverIndex: (index: number) => void;
  onDragLeave: () => void;
  onDrop: (index: number) => void;
  onDragEnd: () => void;
};

type SelectionGesture = {
  pointerId: number;
  anchorId: string;
  baseIds: string[];
  lastId: string;
  clientX: number;
  clientY: number;
};

/** Only the visible rows are mounted, so large scripts stay responsive. */
export const SubtitleList = ({
  events,
  selectedIds,
  onSelectionChange,
  onMove,
  revealRequest,
}: SubtitleListProps) => {
  const dragId = useRef<string | null>(null);
  const listRef = useRef<VirtuosoHandle>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLElement | null>(null);
  const anchorId = useRef<string | null>(null);
  const selection = useRef<SelectionGesture | null>(null);
  const latest = useRef({ events, onSelectionChange });
  latest.current = { events, onSelectionChange };
  const [dropIndex, setDropIndex] = useState<number | null>(null);

  useEffect(() => {
    let frame: number | null = null;
    const stop = () => {
      selection.current = null;
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
    };
    const extend = () => {
      frame = null;
      const gesture = selection.current;
      const scroller = scrollerRef.current;
      if (!gesture || !scroller) return;
      const bounds = scroller.getBoundingClientRect();
      if (gesture.clientX >= bounds.left && gesture.clientX <= bounds.right) {
        const edge = 28;
        if (gesture.clientY < bounds.top + edge) scroller.scrollTop -= 12;
        else if (gesture.clientY > bounds.bottom - edge)
          scroller.scrollTop += 12;
        const y = Math.max(
          bounds.top + 1,
          Math.min(bounds.bottom - 1, gesture.clientY),
        );
        const row = document
          .elementFromPoint(gesture.clientX, y)
          ?.closest<HTMLElement>("[data-subtitle-id]");
        const id = row?.dataset.subtitleId;
        if (
          id &&
          containerRef.current?.contains(row) &&
          id !== gesture.lastId
        ) {
          gesture.lastId = id;
          latest.current.onSelectionChange(
            selectSubtitleRange(
              latest.current.events,
              gesture.anchorId,
              id,
              gesture.baseIds,
            ),
          );
        }
      }
      frame = requestAnimationFrame(extend);
    };
    const move = (event: PointerEvent) => {
      const gesture = selection.current;
      if (!gesture || event.pointerId !== gesture.pointerId) return;
      if (event.buttons === 0) {
        stop();
        return;
      }
      gesture.clientX = event.clientX;
      gesture.clientY = event.clientY;
      if (frame !== null) cancelAnimationFrame(frame);
      extend();
    };
    const finish = (event: PointerEvent) => {
      if (event.pointerId !== selection.current?.pointerId) return;
      if (frame !== null) {
        cancelAnimationFrame(frame);
        extend();
      }
      stop();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
    window.addEventListener("blur", stop);
    return () => {
      stop();
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
      window.removeEventListener("blur", stop);
    };
  }, []);

  useEffect(() => {
    if (!revealRequest) return;
    const index = events.findIndex((event) => event.id === revealRequest.id);
    if (index !== -1)
      listRef.current?.scrollIntoView({ index, behavior: "auto" });
    // Only a new request object should scroll, not every change to the events.
  }, [revealRequest]);

  // Virtuoso re-renders visible rows only when this context changes.
  const context = useMemo<RowContext>(
    () => ({
      events,
      selectedIds,
      dropIndex,
      onSelectionStart: (id, event) => {
        if (event.button !== 0) return;
        containerRef.current?.focus({ preventScroll: true });
        const additive = event.ctrlKey || event.metaKey;
        const previousIds = [...selectedIds];
        const baseIds = additive ? previousIds : [];
        const anchor = event.shiftKey
          ? (anchorId.current ?? previousIds[previousIds.length - 1] ?? id)
          : id;
        if (!event.shiftKey) anchorId.current = id;
        if (event.shiftKey)
          onSelectionChange(selectSubtitleRange(events, anchor, id, baseIds));
        else
          onSelectionChange(
            additive
              ? selectedIds.has(id)
                ? baseIds.filter((selectedId) => selectedId !== id)
                : [...baseIds, id]
              : [id],
          );
        if (event.pointerType === "touch") return;
        event.preventDefault();
        selection.current = {
          pointerId: event.pointerId,
          anchorId: anchor,
          baseIds,
          lastId: id,
          clientX: event.clientX,
          clientY: event.clientY,
        };
      },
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
    [events, selectedIds, dropIndex, onSelectionChange, onMove],
  );

  if (events.length === 0) {
    return (
      <div className="subtitle-list">
        <div className="subtitle-list-empty">
          No subtitles yet. Click Add to create one.
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="subtitle-list"
      role="listbox"
      aria-label="Subtitles"
      aria-multiselectable
      tabIndex={0}
    >
      <Virtuoso
        ref={listRef}
        data={events}
        context={context}
        scrollerRef={(element) => {
          scrollerRef.current = element instanceof HTMLElement ? element : null;
        }}
        computeItemKey={(_, item) => item.id}
        itemContent={(index, item, ctx) => (
          <SubtitleRow index={index} item={item} ctx={ctx} />
        )}
      />
    </div>
  );
};

const SubtitleRow = ({
  index,
  item,
  ctx,
}: {
  index: number;
  item: SubtitleItem;
  ctx: RowContext;
}) => {
  const selected = ctx.selectedIds.has(item.id);
  const cps = subtitleCharsPerSecond(item);
  return (
    <div
      role="option"
      aria-selected={selected}
      data-subtitle-id={item.id}
      className={[
        "subtitle-row",
        selected ? "selected" : "",
        ctx.dropIndex === index ? "drop-target" : "",
      ].join(" ")}
      onPointerDown={(event) => ctx.onSelectionStart(item.id, event)}
      onDragOver={(e) => {
        e.preventDefault();
        ctx.onDragOverIndex(index);
      }}
      onDragLeave={ctx.onDragLeave}
      onDrop={(e) => {
        e.preventDefault();
        ctx.onDrop(index);
      }}
    >
      <button
        type="button"
        className="subtitle-row-drag-handle"
        aria-label={`Reorder subtitle ${index + 1}`}
        title="Drag to reorder"
        draggable
        onPointerDown={(event) => event.stopPropagation()}
        onDragStart={(event) => {
          event.stopPropagation();
          ctx.onDragStart(item.id);
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("text/plain", item.id);
        }}
        onDragEnd={ctx.onDragEnd}
      >
        <GripVertical size={18} aria-hidden="true" />
      </button>
      <span className="subtitle-row-index">{index + 1}</span>
      <span className="subtitle-row-time" title="Start">
        {formatAssTimeMs(item.start)}
      </span>
      <span className="subtitle-row-time" title="End">
        {formatAssTimeMs(item.end)}
      </span>
      <span className="subtitle-row-time" title="Duration">
        {formatAssTimeMs(Math.max(0, item.end - item.start))}
      </span>
      <span className="subtitle-row-chars" title="Characters">
        {visibleCharCount(item.text)}
      </span>
      <span
        className={[
          "subtitle-row-cps",
          cps !== null && cps >= CPS_DANGER
            ? "danger"
            : cps !== null && cps >= CPS_WARNING
              ? "warning"
              : "",
        ].join(" ")}
        title="Characters per second"
      >
        {cps ?? "-"}
      </span>
      <span className="subtitle-row-style">{item.style}</span>
      <span className="subtitle-row-text">
        {plainSubtitleText(item.text) || "(empty)"}
      </span>
    </div>
  );
};
