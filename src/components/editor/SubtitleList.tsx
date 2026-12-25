import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { Menu } from "@mantine/core";
import { Virtuoso, type VirtuosoHandle } from "react-virtuoso";
import { GripVertical } from "lucide-react";
import type { SubtitleItem } from "../../utils/ass/types";
import { formatAssTimeMs } from "../../utils/ass/ass";
import { useHotkeyLabels } from "../../hooks/useHotkeyLabels";
import {
  CPS_DANGER,
  CPS_WARNING,
  overlappingSubtitleIds,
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
  onInsertBefore: (id: string) => void;
  onInsertAfter: (id: string) => void;
  /** Duplicates the right-clicked row, or the whole selection when that row is selected. */
  onDuplicate: (id: string) => void;
  /** Scrolls the row with this id into view. A new object is needed for each request. */
  revealRequest?: { id: string } | null;
};

type RowContext = {
  events: SubtitleItem[];
  selectedIds: Set<string>;
  overlapIds: Set<string>;
  dropIndex: number | null;
  onSelectionStart: (id: string, event: ReactPointerEvent) => void;
  onContextMenu: (id: string, event: ReactMouseEvent) => void;
  onReorderStart: (id: string, event: ReactPointerEvent<HTMLElement>) => void;
  onReorderMove: (event: ReactPointerEvent<HTMLElement>) => void;
  onReorderEnd: (event: ReactPointerEvent<HTMLElement>) => void;
};

type ContextMenuState = { id: string; x: number; y: number };

/** The hotkey shown at the right of a menu item. Nothing is rendered when the action is unbound. */
const menuShortcut = (text: string) =>
  text ? <span className="tooltip-shortcut">{text}</span> : undefined;

type ReorderGesture = {
  pointerId: number;
  id: string;
  target: number | null;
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
  onInsertBefore,
  onInsertAfter,
  onDuplicate,
  revealRequest,
}: SubtitleListProps) => {
  const reorder = useRef<ReorderGesture | null>(null);
  const listRef = useRef<VirtuosoHandle>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLElement | null>(null);
  const anchorId = useRef<string | null>(null);
  const selection = useRef<SelectionGesture | null>(null);
  const latest = useRef({ events, onSelectionChange, onMove });
  latest.current = { events, onSelectionChange, onMove };
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const [menu, setMenu] = useState<ContextMenuState | null>(null);
  const hotkey = useHotkeyLabels();

  // The grip uses pointer events rather than native HTML5 drag, which some
  // webviews (including Tauri's) do not deliver reliably.
  const rowIndexAt = (clientX: number, clientY: number) => {
    const row = document
      .elementFromPoint(clientX, clientY)
      ?.closest<HTMLElement>("[data-subtitle-id]");
    if (!row || !containerRef.current?.contains(row)) return null;
    const index = latest.current.events.findIndex(
      (event) => event.id === row.dataset.subtitleId,
    );
    return index === -1 ? null : index;
  };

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
  const overlapIds = useMemo(
    () => overlappingSubtitleIds(events, selectedIds),
    [events, selectedIds],
  );

  const context = useMemo<RowContext>(
    () => ({
      events,
      selectedIds,
      overlapIds,
      dropIndex,
      onContextMenu: (id, event) => {
        event.preventDefault();
        if (!selectedIds.has(id)) onSelectionChange([id]);
        setMenu({ id, x: event.clientX, y: event.clientY });
      },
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
      onReorderStart: (id, event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        reorder.current = { pointerId: event.pointerId, id, target: null };
      },
      onReorderMove: (event) => {
        const gesture = reorder.current;
        if (!gesture || event.pointerId !== gesture.pointerId) return;
        const scroller = scrollerRef.current;
        if (scroller) {
          const bounds = scroller.getBoundingClientRect();
          const edge = 28;
          if (event.clientY < bounds.top + edge) scroller.scrollTop -= 12;
          else if (event.clientY > bounds.bottom - edge)
            scroller.scrollTop += 12;
        }
        const target = rowIndexAt(event.clientX, event.clientY);
        if (target === null) return;
        gesture.target = target;
        setDropIndex(target);
      },
      onReorderEnd: (event) => {
        const gesture = reorder.current;
        if (!gesture || event.pointerId !== gesture.pointerId) return;
        reorder.current = null;
        if (event.currentTarget.hasPointerCapture(event.pointerId))
          event.currentTarget.releasePointerCapture(event.pointerId);
        setDropIndex(null);
        const from = events.findIndex((item) => item.id === gesture.id);
        if (from !== -1 && gesture.target !== null && from !== gesture.target)
          onMove(from, gesture.target);
      },
    }),
    [events, selectedIds, overlapIds, dropIndex, onSelectionChange, onMove],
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

  const runMenuAction = (action: (id: string) => void) => {
    if (menu) action(menu.id);
    setMenu(null);
  };

  return (
    <div
      ref={containerRef}
      className="subtitle-list"
      role="listbox"
      aria-label="Subtitles"
      aria-multiselectable
      tabIndex={0}
    >
      <Menu
        opened={menu !== null}
        onChange={(opened) => {
          if (!opened) setMenu(null);
        }}
        position="bottom-start"
        withinPortal
      >
        <Menu.Target>
          <span
            aria-hidden="true"
            style={{
              position: "fixed",
              left: menu?.x ?? 0,
              top: menu?.y ?? 0,
              width: 0,
              height: 0,
            }}
          />
        </Menu.Target>
        <Menu.Dropdown>
          <Menu.Item
            onClick={() => runMenuAction(onInsertBefore)}
            rightSection={menuShortcut(hotkey("subtitle.insertBefore"))}
          >
            Insert before
          </Menu.Item>
          <Menu.Item
            onClick={() => runMenuAction(onInsertAfter)}
            rightSection={menuShortcut(hotkey("subtitle.insertFollowing"))}
          >
            Insert after
          </Menu.Item>
          <Menu.Item
            onClick={() => runMenuAction(onDuplicate)}
            rightSection={menuShortcut(hotkey("edit.duplicate"))}
          >
            Duplicate
          </Menu.Item>
        </Menu.Dropdown>
      </Menu>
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
        !selected && ctx.overlapIds.has(item.id) ? "overlap" : "",
        ctx.dropIndex === index ? "drop-target" : "",
      ].join(" ")}
      onPointerDown={(event) => ctx.onSelectionStart(item.id, event)}
      onContextMenu={(event) => ctx.onContextMenu(item.id, event)}
    >
      <button
        type="button"
        className="subtitle-row-drag-handle"
        aria-label={`Reorder subtitle ${index + 1}`}
        title="Drag to reorder"
        onPointerDown={(event) => {
          event.stopPropagation();
          ctx.onReorderStart(item.id, event);
        }}
        onPointerMove={ctx.onReorderMove}
        onPointerUp={ctx.onReorderEnd}
        onPointerCancel={ctx.onReorderEnd}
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
