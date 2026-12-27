import type {
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
} from "react";
import { useAtomValue } from "jotai";
import { GripVertical, MessageSquare } from "lucide-react";
import { cpsThresholdsAtom } from "../../state/cps";
import { findHighlightAtom } from "../../state/findHighlight";
import type { SubtitleItem } from "../../utils/ass/types";
import { formatAssTimeMs } from "../../utils/ass/ass";
import {
  cpsLevel,
  longestLineLength,
  plainSubtitleText,
  subtitleCharsPerSecond,
  visibleCharCount,
} from "../../utils/editor/subtitles";
import { highlightSegments } from "../../utils/editor/findReplace";

export type RowContext = {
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

export const SubtitleRow = ({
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
  const cpsThresholds = useAtomValue(cpsThresholdsAtom);
  const highlight = useAtomValue(findHighlightAtom);
  const plainText = plainSubtitleText(item.text);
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
      <span
        className="subtitle-row-comment"
        title="Comment line"
        aria-label="Comment line"
      >
        {item.comment ? <MessageSquare size={14} aria-hidden="true" /> : null}
      </span>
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
      <span className="subtitle-row-chars" title="Longest line length">
        {longestLineLength(item.text)}
      </span>
      <span
        className={[
          "subtitle-row-cps",
          cpsLevel(cps, cpsThresholds) ?? "",
        ].join(" ")}
        title="Characters per second"
      >
        {cps ?? "-"}
      </span>
      <span className="subtitle-row-style">{item.style}</span>
      <span className="subtitle-row-effect" title="Effect">
        {item.effect || "-"}
      </span>
      <span className="subtitle-row-text">
        {plainText
          ? highlight?.query
            ? highlightSegments(
                plainText,
                highlight.query,
                highlight.matchCase,
              ).map((segment, i) =>
                segment.match ? (
                  <mark key={i} className="find-match">
                    {segment.text}
                  </mark>
                ) : (
                  <span key={i}>{segment.text}</span>
                ),
              )
            : plainText
          : "(empty)"}
      </span>
    </div>
  );
};
