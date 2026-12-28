import type {
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
} from "react";
import { useAtomValue } from "jotai";
import { GripVertical, MessageSquare } from "lucide-react";
import { cpsThresholdsAtom } from "@/modules/subtitles/state/cps";
import { findHighlightAtom } from "@/modules/subtitles/state/findHighlight";
import type { SubtitleItem } from "@/modules/ass/utils/types";
import { formatAssTimeMs } from "@/modules/ass/utils/ass";
import {
  cpsLevel,
  longestLineLength,
  plainSubtitleText,
  subtitleCharsPerSecond,
  visibleCharCount,
} from "@/modules/subtitles/utils/subtitles";
import { highlightSegments } from "@/modules/tools/utils/findReplace";
import { tagHighlightSegments } from "@/modules/ass/utils/tagHighlight";
import { tagHighlightAtom } from "@/modules/settings/state/preferences";
import type { ListColumn } from "@/modules/subtitles/config/subtitleList";

/** Fixed column widths in pixels, in Aegisub's order, before the text column. */
const columnWidths = (columns: ReadonlySet<ListColumn>): number[] => [
  28,
  32,
  28,
  ...(columns.has("layer") ? [36] : []),
  96,
  96,
  88,
  ...(columns.has("stats") ? [48, 48, 48] : []),
  80,
  ...(columns.has("actor") ? [80] : []),
  ...(columns.has("effect") ? [80] : []),
  ...(columns.has("margins") ? [40, 40, 40] : []),
];

/** The text column never gets narrower than this; below it the list scrolls sideways. */
const TEXT_MIN_WIDTH = 160;
/** Matches the row's CSS gap and horizontal padding. */
const COLUMN_GAP = 8;
const ROW_PADDING = 10;

/** CSS grid columns for the list. The header and every row share it. */
export const subtitleRowTemplate = (columns: ReadonlySet<ListColumn>): string =>
  [
    ...columnWidths(columns).map((width) => `${width}px`),
    `minmax(${TEXT_MIN_WIDTH}px, 1fr)`,
  ].join(" ");

/** Narrowest a row can be before its text column would shrink below its minimum. */
export const subtitleRowMinWidth = (
  columns: ReadonlySet<ListColumn>,
): number => {
  const widths = columnWidths(columns);
  return (
    widths.reduce((sum, width) => sum + width, 0) +
    TEXT_MIN_WIDTH +
    COLUMN_GAP * widths.length +
    ROW_PADDING * 2
  );
};

/** Column titles above the rows. Empty cells sit over the grip and comment icon. */
export const SubtitleListHeader = ({
  columns,
}: {
  columns: ReadonlySet<ListColumn>;
}) => (
  <div className="subtitle-row subtitle-list-header" aria-hidden="true">
    <span />
    <span>#</span>
    <span />
    {columns.has("layer") && <span title="Layer">L</span>}
    <span>Start</span>
    <span>End</span>
    <span>Duration</span>
    {columns.has("stats") && (
      <>
        <span className="subtitle-row-chars">Chars</span>
        <span className="subtitle-row-chars">LLL</span>
        <span className="subtitle-row-chars">CPS</span>
      </>
    )}
    <span>Style</span>
    {columns.has("actor") && <span>Actor</span>}
    {columns.has("effect") && <span>Effect</span>}
    {columns.has("margins") && (
      <>
        <span className="subtitle-row-chars">Left</span>
        <span className="subtitle-row-chars">Right</span>
        <span className="subtitle-row-chars">Vert</span>
      </>
    )}
    <span>Text</span>
  </div>
);

/** A margin of 0 means the style's margin, so it is left blank like in Aegisub. */
const marginText = (value: number) => (value === 0 ? "" : String(value));

export type RowContext = {
  events: SubtitleItem[];
  selectedIds: Set<string>;
  overlapIds: Set<string>;
  dropIndex: number | null;
  columns: ReadonlySet<ListColumn>;
  /** 1-based position of each subtitle in the whole script, so filtered rows keep their numbers. */
  lineNumbers: ReadonlyMap<string, number>;
  /** Reordering is off while the list is filtered, since hidden rows would make the target ambiguous. */
  canReorder: boolean;
  /** The line under the playhead, or null. */
  currentId: string | null;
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
  const showTags = useAtomValue(tagHighlightAtom);
  const plainText = plainSubtitleText(item.text);
  const { columns } = ctx;
  const lineNumber = ctx.lineNumbers.get(item.id) ?? index + 1;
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
        ctx.currentId === item.id ? "current" : "",
      ].join(" ")}
      onPointerDown={(event) => ctx.onSelectionStart(item.id, event)}
      onContextMenu={(event) => ctx.onContextMenu(item.id, event)}
    >
      <button
        type="button"
        className="subtitle-row-drag-handle"
        aria-label={`Reorder subtitle ${lineNumber}`}
        title={
          ctx.canReorder ? "Drag to reorder" : "Clear the filter to reorder"
        }
        disabled={!ctx.canReorder}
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
      <span className="subtitle-row-index">{lineNumber}</span>
      <span
        className="subtitle-row-comment"
        title="Comment line"
        aria-label="Comment line"
      >
        {item.comment ? <MessageSquare size={14} aria-hidden="true" /> : null}
      </span>
      {columns.has("layer") && (
        <span className="subtitle-row-chars" title="Layer">
          {item.layer}
        </span>
      )}
      <span className="subtitle-row-time" title="Start">
        {formatAssTimeMs(item.start)}
      </span>
      <span className="subtitle-row-time" title="End">
        {formatAssTimeMs(item.end)}
      </span>
      <span className="subtitle-row-time" title="Duration">
        {formatAssTimeMs(Math.max(0, item.end - item.start))}
      </span>
      {columns.has("stats") && (
        <>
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
        </>
      )}
      <span className="subtitle-row-style">{item.style}</span>
      {columns.has("actor") && (
        <span className="subtitle-row-style">{item.name}</span>
      )}
      {columns.has("effect") && (
        <span className="subtitle-row-style">{item.effect}</span>
      )}
      {columns.has("margins") && (
        <>
          <span className="subtitle-row-chars">{marginText(item.marginL)}</span>
          <span className="subtitle-row-chars">{marginText(item.marginR)}</span>
          <span className="subtitle-row-chars">{marginText(item.marginV)}</span>
        </>
      )}
      <span className="subtitle-row-text">
        {plainText
          ? (showTags
              ? tagHighlightSegments(
                  item.text.replace(/\\N/gi, " ").trim(),
                  highlight?.query ?? "",
                  highlight?.matchCase ?? false,
                  true,
                )
              : highlightSegments(
                  plainText,
                  highlight?.query ?? "",
                  highlight?.matchCase ?? false,
                ).map((segment) => ({ ...segment, tag: false }))
            ).map((segment, i) => {
              const content = (
                <span className={segment.tag ? "ass-override-tag" : undefined}>
                  {segment.text}
                </span>
              );
              return segment.match ? (
                <mark key={i} className="find-match">
                  {content}
                </mark>
              ) : (
                <span key={i}>{content}</span>
              );
            })
          : "(empty)"}
      </span>
    </div>
  );
};
