import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { Menu } from "@mantine/core";
import { useAtomValue } from "jotai";
import { Virtuoso, type VirtuosoHandle } from "react-virtuoso";
import type { SubtitleItem } from "@/modules/ass/utils/types";
import { useHotkeyLabels } from "@/modules/hotkeys/hooks/useHotkeyLabels";
import {
  getPlayheadMs,
  subscribePlayhead,
} from "@/modules/timeline/state/playhead";
import {
  EMPTY_LIST_FILTER,
  listColumnsAtom,
  listFilterAtom,
  showListFilterAtom,
} from "@/modules/subtitles/state/subtitleList";
import { autoScrollAtom } from "@/modules/timeline/state/timelineDisplay";
import {
  filterSubtitles,
  overlappingSubtitleIds,
  selectSubtitleRange,
} from "@/modules/subtitles/utils/subtitles";
import {
  SubtitleListHeader,
  SubtitleRow,
  subtitleRowMinWidth,
  subtitleRowTemplate,
  type RowContext,
} from "./SubtitleRow";

type SubtitleListProps = {
  events: SubtitleItem[];
  selectedIds: Set<string>;
  onSelectionChange: (ids: string[]) => void;
  onMove: (from: number, to: number) => void;
  onInsertBefore: (id: string) => void;
  onInsertAfter: (id: string) => void;
  /** Duplicates the right-clicked row, or the whole selection when that row is selected. */
  onDuplicate: (id: string) => void;
  /** Toggles the comment flag of the selection. */
  onToggleComment: () => void;
  /** Sorts all subtitles by start time. */
  onSortByTime: () => void;
  /** Swaps text and style between the two selected subtitles. */
  onSwap: () => void;
  /** Scrolls the row with this id into view. A new object is needed for each request. */
  revealRequest?: { id: string } | null;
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
  onToggleComment,
  onSortByTime,
  onSwap,
  revealRequest,
}: SubtitleListProps) => {
  const reorder = useRef<ReorderGesture | null>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const syncHeader = useCallback(() => {
    if (headerRef.current && scrollerRef.current)
      headerRef.current.scrollLeft = scrollerRef.current.scrollLeft;
  }, []);
  const listRef = useRef<VirtuosoHandle>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLElement | null>(null);
  const anchorId = useRef<string | null>(null);
  const selection = useRef<SelectionGesture | null>(null);
  const savedFilter = useAtomValue(listFilterAtom);
  const showFilter = useAtomValue(showListFilterAtom);
  // A hidden filter bar must not leave rows hidden with no way to see why.
  const filter = showFilter ? savedFilter : EMPTY_LIST_FILTER;
  const columnList = useAtomValue(listColumnsAtom);
  const columns = useMemo(() => new Set(columnList), [columnList]);
  // Rows shown after the list filter. It is the same array as `events` when no filter is set.
  const visible = useMemo(
    () => filterSubtitles(events, filter),
    [events, filter],
  );
  const canReorder = visible === events;
  const lineNumbers = useMemo(
    () => new Map(events.map((event, index) => [event.id, index + 1])),
    [events],
  );
  // The line under the playhead, marked in the list and scrolled into view as playback moves on.
  const autoScroll = useAtomValue(autoScrollAtom);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const currentRef = useRef<string | null>(null);
  useEffect(() => {
    if (!autoScroll) {
      currentRef.current = null;
      setCurrentId(null);
      return;
    }
    const update = (scroll: boolean) => {
      const ms = getPlayheadMs();
      const index = visible.findIndex(
        (event) => !event.comment && event.start <= ms && ms < event.end,
      );
      const id = index === -1 ? null : visible[index].id;
      if (id === currentRef.current) return;
      currentRef.current = id;
      setCurrentId(id);
      if (scroll && id !== null)
        listRef.current?.scrollIntoView({ index, behavior: "auto" });
    };
    // Mounting or editing only refreshes the marker. The list scrolls when the playhead moves
    // onto another line, so typing in a line away from the playhead never yanks the list back.
    update(false);
    return subscribePlayhead(() => update(true));
  }, [autoScroll, visible]);
  const latest = useRef({ events: visible, onSelectionChange, onMove });
  latest.current = { events: visible, onSelectionChange, onMove };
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
    const index = visible.findIndex((event) => event.id === revealRequest.id);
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
      events: visible,
      selectedIds,
      overlapIds,
      dropIndex,
      columns,
      lineNumbers,
      canReorder,
      currentId,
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
          onSelectionChange(selectSubtitleRange(visible, anchor, id, baseIds));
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
        if (event.button !== 0 || !canReorder) return;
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
    [
      events,
      visible,
      selectedIds,
      overlapIds,
      dropIndex,
      columns,
      lineNumbers,
      canReorder,
      currentId,
      onSelectionChange,
      onMove,
    ],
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

  const onListKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.target !== containerRef.current) return;
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const list = latest.current.events;
    if (list.length === 0) return;
    e.preventDefault();
    const step = e.key === "ArrowUp" ? -1 : 1;
    const selectedIndex = list.findIndex((event) => selectedIds.has(event.id));
    const next =
      selectedIndex === -1
        ? step > 0
          ? 0
          : list.length - 1
        : Math.min(list.length - 1, Math.max(0, selectedIndex + step));
    const anchor =
      anchorId.current && list.some((event) => event.id === anchorId.current)
        ? anchorId.current
        : list[Math.max(selectedIndex, 0)].id;
    if (e.shiftKey) {
      onSelectionChange(selectSubtitleRange(list, anchor, list[next].id));
    } else {
      anchorId.current = list[next].id;
      onSelectionChange([list[next].id]);
    }
    listRef.current?.scrollIntoView({ index: next, behavior: "auto" });
  };

  const columnStyle = {
    "--subtitle-row-columns": subtitleRowTemplate(columns),
    "--subtitle-row-min-width": `${subtitleRowMinWidth(columns)}px`,
  } as CSSProperties;

  return (
    <div
      ref={containerRef}
      className="subtitle-list"
      role="listbox"
      aria-label="Subtitles"
      aria-multiselectable
      tabIndex={0}
      style={columnStyle}
      onKeyDown={onListKeyDown}
    >
      {/* The header can't scroll itself; it follows the rows' horizontal scroll. */}
      <div ref={headerRef} className="subtitle-list-header-viewport">
        <SubtitleListHeader columns={columns} />
      </div>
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
          <Menu.Item
            onClick={() => runMenuAction(onToggleComment)}
            rightSection={menuShortcut(hotkey("subtitle.toggleComment"))}
          >
            Toggle comment
          </Menu.Item>
          <Menu.Item
            onClick={() => runMenuAction(onSwap)}
            rightSection={menuShortcut(hotkey("subtitle.swap"))}
          >
            Swap text of two lines
          </Menu.Item>
          <Menu.Item onClick={() => runMenuAction(onSortByTime)}>
            Sort by time
          </Menu.Item>
        </Menu.Dropdown>
      </Menu>
      {visible.length === 0 && (
        <div className="subtitle-list-empty">
          No subtitles match the filter.
        </div>
      )}
      <Virtuoso
        ref={listRef}
        className="subtitle-list-rows"
        data={visible}
        context={context}
        scrollerRef={(element) => {
          const scroller = element instanceof HTMLElement ? element : null;
          if (scroller !== scrollerRef.current) {
            scrollerRef.current?.removeEventListener("scroll", syncHeader);
            scroller?.addEventListener("scroll", syncHeader, { passive: true });
          }
          scrollerRef.current = scroller;
        }}
        computeItemKey={(_, item) => item.id}
        itemContent={(index, item, ctx) => (
          <SubtitleRow index={index} item={item} ctx={ctx} />
        )}
      />
    </div>
  );
};
