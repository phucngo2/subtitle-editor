import {
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";
import { Button, Group, SegmentedControl } from "@mantine/core";
import type { AssScript, SubtitleItem } from "@/modules/ass/utils/types";
import {
  getVideoViewport,
  videoDisplaySize,
} from "@/modules/media/utils/media";
import { getPlayheadMs } from "@/modules/timeline/state/playhead";
import {
  alignmentColumn,
  alignmentRow,
  boxOrigin,
  defaultAnchor,
  readAlignment,
  readTypesettingTags,
  readClipInverse,
  setClipInverse,
  visibleText,
  writeTypesettingTags,
  type ClipRect,
  type Point,
  type TypesettingTags,
} from "@/modules/typesetting/utils/typesetting";
import {
  drawingText,
  moveAtTime,
  moveTag,
  polygonPath,
  readMove,
  removeDrawing,
  replaceTag,
  toDrawingSpace,
  vectorClipTag,
  writeMove,
} from "@/modules/typesetting/utils/shapes";

const ROTATE_DISTANCE_PX = 56;

type TypesettingOverlayProps = {
  videoRef: RefObject<HTMLVideoElement | null>;
  script: AssScript;
  item: SubtitleItem;
  onCommit: (text: string) => void;
};

type Picture = { left: number; top: number; width: number; height: number };
type Tool = "drag" | "move" | "vectorClip" | "drawing";
/** A drag edits the event text. Each move starts from the original text, so the transform is pure. */
type DragUpdate = (pointer: Point, start: Point) => (text: string) => string;

const TOOLS: { value: Tool; label: string }[] = [
  { value: "drag", label: "Drag" },
  { value: "move", label: "Move" },
  { value: "vectorClip", label: "Vector clip" },
  { value: "drawing", label: "Drawing" },
];

const CLIP_PATTERN = /^\\i?clip\(/;

const tagsEdit =
  (changes: Partial<TypesettingTags>): ((text: string) => string) =>
  (text) =>
    writeTypesettingTags(text, changes);

const unchanged = (text: string) => text;

const numberOr = (value: string | undefined, fallback: number) => {
  const parsed = parseFloat(value ?? "");
  return Number.isFinite(parsed) ? parsed : fallback;
};

const round = (value: number) => Math.round(value * 10) / 10;

let measureContext: CanvasRenderingContext2D | null | undefined;
/**
 * Width of the text in PlayRes units at 100% scale. Approximate: the browser
 * does not expose libass metrics, so this uses the canvas font metrics.
 */
const measureTextWidth = (text: string, fontName: string, fontSize: number) => {
  if (measureContext === undefined) {
    measureContext = document.createElement("canvas").getContext("2d");
  }
  if (!measureContext || !text) return 0;
  measureContext.font = `${fontSize}px "${fontName}", sans-serif`;
  return measureContext.measureText(text).width;
};

const handleStyle = (
  at: Point,
  color: string,
  cursor: string,
): CSSProperties => ({
  position: "absolute",
  left: at.x,
  top: at.y,
  width: 12,
  height: 12,
  marginLeft: -6,
  marginTop: -6,
  borderRadius: "50%",
  background: color,
  border: "2px solid #fff",
  boxShadow: "0 0 2px rgba(0, 0, 0, 0.6)",
  pointerEvents: "auto",
  touchAction: "none",
  cursor,
});

type HandleProps = {
  at: Point;
  label: string;
  color: string;
  cursor: string;
  onPointerDown: (event: ReactPointerEvent) => void;
};

const Handle = ({ at, label, color, cursor, onPointerDown }: HandleProps) => (
  <div
    role="button"
    aria-label={label}
    title={label}
    onPointerDown={onPointerDown}
    style={handleStyle(at, color, cursor)}
  />
);

/**
 * Handles for position, origin, rotation, clip and scale, drawn over the libass
 * picture. Handles work in PlayRes units; a drag is committed once on release.
 */
export const TypesettingOverlay = ({
  videoRef,
  script,
  item,
  onCommit,
}: TypesettingOverlayProps) => {
  const overlayRef = useRef<HTMLDivElement>(null);
  const [picture, setPicture] = useState<Picture | null>(null);
  const [tool, setTool] = useState<Tool>("drag");
  const [points, setPoints] = useState<Point[]>([]);
  // The event text while a drag is in progress; null when idle.
  const [draftText, setDraftText] = useState<string | null>(null);
  const draftRef = useRef<string | null>(null);

  useLayoutEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    // Same geometry as SubtitlePreview, so handles line up with the libass canvas.
    const measure = () => {
      const display = videoDisplaySize(video);
      const viewport = getVideoViewport(
        video.clientWidth,
        video.clientHeight,
        display.width,
        display.height,
      );
      setPicture(
        viewport
          ? {
              left: video.offsetLeft + viewport.left,
              top: video.offsetTop + viewport.top,
              width: viewport.width,
              height: viewport.height,
            }
          : null,
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(video);
    // The player positions the video with inline styles (zoom, aspect ratio, centring), which can
    // move it without resizing it, so style changes trigger a new measurement too.
    const styleObserver = new MutationObserver(measure);
    styleObserver.observe(video, {
      attributes: true,
      attributeFilter: ["style"],
    });
    video.addEventListener("loadedmetadata", measure);
    return () => {
      observer.disconnect();
      styleObserver.disconnect();
      video.removeEventListener("loadedmetadata", measure);
    };
  }, [videoRef]);

  if (!picture) return null;

  const playRes = {
    x: numberOr(script.info.PlayResX, 1920),
    y: numberOr(script.info.PlayResY, 1080),
  };
  const displayText = draftText ?? item.text;
  const style = script.styles.find((s) => s.Name === item.style);
  const tags = readTypesettingTags(displayText);
  const alignment = readAlignment(displayText, numberOr(style?.Alignment, 2));
  // Same order as Aegisub: \pos first, then the start of a \move, then the style alignment.
  const anchor =
    tags.pos ??
    readMove(displayText)?.from ??
    defaultAnchor(
      alignment,
      {
        left: item.marginL || numberOr(style?.MarginL, 0),
        right: item.marginR || numberOr(style?.MarginR, 0),
        vertical: item.marginV || numberOr(style?.MarginV, 0),
      },
      playRes,
    );
  const centre = tags.org ?? anchor;
  const fontName = (style?.Fontname ?? "Arial").replace(/"/g, "");
  const fontSize = numberOr(style?.Fontsize, 48);
  const fscx = tags.fscx ?? 100;
  const fscy = tags.fscy ?? 100;
  const textWidth = measureTextWidth(
    visibleText(item.text),
    fontName,
    fontSize,
  );
  const boxWidth = (textWidth * fscx) / 100;
  const boxHeight = (fontSize * fscy) / 100;
  const boxTopLeft = boxOrigin(alignment, anchor, boxWidth, boxHeight);
  const frame: ClipRect = tags.clip ?? {
    x1: 0,
    y1: 0,
    x2: playRes.x,
    y2: playRes.y,
  };

  const toPx = (p: Point): Point => ({
    x: (p.x / playRes.x) * picture.width,
    y: (p.y / playRes.y) * picture.height,
  });

  const toPlayRes = (clientX: number, clientY: number): Point => {
    const rect = overlayRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
    return {
      x: ((clientX - rect.left) / rect.width) * playRes.x,
      y: ((clientY - rect.top) / rect.height) * playRes.y,
    };
  };

  // Tracks the pointer until release. Each move calls `onMove` with the pointer and the start point.
  const trackPointer = (
    event: ReactPointerEvent,
    onMove: (pointer: Point, start: Point) => void,
    onEnd: () => void,
  ) => {
    event.preventDefault();
    event.stopPropagation();
    const start = toPlayRes(event.clientX, event.clientY);
    const move = (e: PointerEvent) =>
      onMove(toPlayRes(e.clientX, e.clientY), start);
    const end = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      onEnd();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  };

  // A drag previews its edit as draft text, then commits the whole drag as one edit on release.
  const beginDrag = (event: ReactPointerEvent, update: DragUpdate) =>
    trackPointer(
      event,
      (pointer, start) => {
        draftRef.current = update(pointer, start)(item.text);
        setDraftText(draftRef.current);
      },
      () => {
        const next = draftRef.current;
        draftRef.current = null;
        setDraftText(null);
        if (next !== null && next !== item.text) onCommit(next);
      },
    );

  const dragPosition = (event: ReactPointerEvent) =>
    beginDrag(event, (p, s) =>
      tagsEdit({
        pos: {
          x: round(anchor.x + p.x - s.x),
          y: round(anchor.y + p.y - s.y),
        },
      }),
    );

  const dragOrigin = (event: ReactPointerEvent, origin: Point) =>
    beginDrag(event, (p, s) =>
      tagsEdit({
        org: { x: round(origin.x + p.x - s.x), y: round(origin.y + p.y - s.y) },
      }),
    );

  // Angle from the rotation centre to the pointer. ASS rotates counter-clockwise on screen.
  const dragRotation = (event: ReactPointerEvent) =>
    beginDrag(event, (p) => {
      const dx = p.x - centre.x;
      const dy = p.y - centre.y;
      const degrees = (Math.atan2(-dx, -dy) * 180) / Math.PI;
      return tagsEdit({ frz: round(degrees) });
    });

  const dragClipEdge = (event: ReactPointerEvent, edge: keyof ClipRect) => {
    const opposite: Record<keyof ClipRect, keyof ClipRect> = {
      x1: "x2",
      x2: "x1",
      y1: "y2",
      y2: "y1",
    };
    const lower = edge === "x1" || edge === "y1";
    beginDrag(event, (p, s) => {
      const delta = edge.startsWith("x") ? p.x - s.x : p.y - s.y;
      const next = frame[edge] + delta;
      const limit = frame[opposite[edge]];
      // Keep the edge on its side of the opposite one so the rectangle never inverts.
      const bounded = lower
        ? Math.min(next, limit - 1)
        : Math.max(next, limit + 1);
      return tagsEdit({ clip: { ...frame, [edge]: round(bounded) } });
    });
  };

  // Scale handles sit on the box edge that moves when the scale changes, for the given alignment.
  const column = alignmentColumn(alignment);
  const row = alignmentRow(alignment);
  const xEdge = column === 2 ? boxTopLeft.x : boxTopLeft.x + boxWidth;
  const yEdge = row === 0 ? boxTopLeft.y : boxTopLeft.y + boxHeight;
  const widthFactor = column === 1 ? 2 : column === 2 ? -1 : 1;
  const heightFactor = row === 1 ? 2 : row === 0 ? -1 : 1;

  const dragScaleX = (event: ReactPointerEvent) =>
    beginDrag(event, (p, s) => {
      if (textWidth <= 0) return unchanged;
      const grown = boxWidth + widthFactor * (p.x - s.x);
      return tagsEdit({
        fscx: Math.max(1, Math.round((grown / textWidth) * 100)),
      });
    });

  const dragScaleY = (event: ReactPointerEvent) =>
    beginDrag(event, (p, s) => {
      if (fontSize <= 0) return unchanged;
      const grown = boxHeight + heightFactor * (p.y - s.y);
      return tagsEdit({
        fscy: Math.max(1, Math.round((grown / fontSize) * 100)),
      });
    });

  // Moves one end of the \move by the pointer delta, from its position in the original text.
  const dragMoveEnd = (event: ReactPointerEvent, edge: "from" | "to") => {
    const origin = edge === "from" ? currentMove?.from : currentMove?.to;
    if (!origin) return;
    beginDrag(event, (p, s) => (text) => {
      const current = readMove(text);
      if (!current) return text;
      return writeMove(text, {
        ...current,
        [edge]: {
          x: round(origin.x + p.x - s.x),
          y: round(origin.y + p.y - s.y),
        },
      });
    });
  };

  // Sets the move's start or end to the current anchor, at the playhead's time within the line.
  const setMoveEdge = (edge: "start" | "end") =>
    onCommit(
      moveAtTime(
        item.text,
        anchor,
        edge,
        getPlayheadMs() - item.start,
        item.end - item.start,
      ),
    );

  const addPoint = (event: ReactPointerEvent) => {
    setPoints((current) => [
      ...current,
      toPlayRes(event.clientX, event.clientY),
    ]);
  };

  const dragPoint = (event: ReactPointerEvent, index: number) => {
    const origin = points[index];
    if (!origin) return;
    trackPointer(
      event,
      (p, s) =>
        setPoints((current) =>
          current.map((point, i) =>
            i === index
              ? {
                  x: round(origin.x + p.x - s.x),
                  y: round(origin.y + p.y - s.y),
                }
              : point,
          ),
        ),
      () => undefined,
    );
  };

  const applyClip = (inverse: boolean) => {
    onCommit(
      replaceTag(
        item.text,
        CLIP_PATTERN,
        vectorClipTag(polygonPath(points), inverse),
      ),
    );
    setPoints([]);
  };

  const clearClip = () => onCommit(replaceTag(item.text, CLIP_PATTERN, null));
  const clearDrawing = () => onCommit(removeDrawing(item.text));
  const applyDrawing = () => {
    // The drawing is placed at the anchor shown on the canvas. As in Aegisub, a \pos takes over
    // from a \move; a \move that is the anchor keeps its motion. Scale and rotation are undone
    // in the points, so the drawing still renders where it was drawn.
    const origin = { x: Math.round(anchor.x), y: Math.round(anchor.y) };
    const existingMove = readMove(item.text);
    const position =
      !tags.pos && existingMove
        ? moveTag(
            existingMove.from,
            existingMove.to,
            existingMove.times ?? undefined,
          )
        : `\\pos(${origin.x},${origin.y})`;
    const relative = toDrawingSpace(points, origin, tags.org ?? origin, {
      scaleX: tags.fscx ?? 100,
      scaleY: tags.fscy ?? 100,
      rotation: tags.frz ?? 0,
    });
    onCommit(
      drawingText(item.text, polygonPath(relative), ["\\an7", position]),
    );
    setPoints([]);
  };

  const selectTool = (value: Tool) => {
    setTool(value);
    setPoints([]);
  };

  const centrePx = toPx(centre);
  const theta = ((tags.frz ?? 0) * Math.PI) / 180;
  const rotatePx = {
    x: centrePx.x - ROTATE_DISTANCE_PX * Math.sin(theta),
    y: centrePx.y - ROTATE_DISTANCE_PX * Math.cos(theta),
  };
  const anchorPx = toPx(anchor);
  const boxTopLeftPx = toPx(boxTopLeft);
  const boxBottomRightPx = toPx({
    x: boxTopLeft.x + boxWidth,
    y: boxTopLeft.y + boxHeight,
  });
  const clipTopLeftPx = toPx({ x: frame.x1, y: frame.y1 });
  const clipBottomRightPx = toPx({ x: frame.x2, y: frame.y2 });
  const midX = (frame.x1 + frame.x2) / 2;
  const midY = (frame.y1 + frame.y2) / 2;
  const boxMidX = boxTopLeft.x + boxWidth / 2;
  const boxMidY = boxTopLeft.y + boxHeight / 2;
  const currentMove = readMove(displayText);

  return (
    <div
      ref={overlayRef}
      className="typesetting-overlay"
      style={{
        position: "absolute",
        left: picture.left,
        top: picture.top,
        width: picture.width,
        height: picture.height,
        pointerEvents: "none",
        zIndex: 3,
      }}
    >
      <svg
        width="100%"
        height="100%"
        style={{ position: "absolute", top: 0, left: 0, overflow: "visible" }}
      >
        <rect
          x={clipTopLeftPx.x}
          y={clipTopLeftPx.y}
          width={clipBottomRightPx.x - clipTopLeftPx.x}
          height={clipBottomRightPx.y - clipTopLeftPx.y}
          fill="none"
          stroke="#e03131"
          strokeDasharray="4 3"
        />
        {textWidth > 0 && (
          <rect
            x={boxTopLeftPx.x}
            y={boxTopLeftPx.y}
            width={boxBottomRightPx.x - boxTopLeftPx.x}
            height={boxBottomRightPx.y - boxTopLeftPx.y}
            fill="none"
            stroke="#7048e8"
            strokeDasharray="2 2"
          />
        )}
        {tags.frz !== null && (
          <line
            x1={centrePx.x}
            y1={centrePx.y}
            x2={rotatePx.x}
            y2={rotatePx.y}
            stroke="#2f9e44"
          />
        )}
      </svg>

      {tool === "drag" && (
        <>
          <Handle
            at={anchorPx}
            label="Position (\\pos)"
            color="#1c7ed6"
            cursor="move"
            onPointerDown={dragPosition}
          />
          {tags.org && (
            <Handle
              at={toPx(tags.org)}
              label="Origin (\\org)"
              color="#f76707"
              cursor="move"
              onPointerDown={(e) => dragOrigin(e, tags.org as Point)}
            />
          )}
          {tags.frz !== null && (
            <Handle
              at={rotatePx}
              label="Rotation (\\frz)"
              color="#2f9e44"
              cursor="grab"
              onPointerDown={dragRotation}
            />
          )}
          <Handle
            at={toPx({ x: frame.x1, y: midY })}
            label="Clip left (\\clip)"
            color="#e03131"
            cursor="ew-resize"
            onPointerDown={(e) => dragClipEdge(e, "x1")}
          />
          <Handle
            at={toPx({ x: frame.x2, y: midY })}
            label="Clip right (\\clip)"
            color="#e03131"
            cursor="ew-resize"
            onPointerDown={(e) => dragClipEdge(e, "x2")}
          />
          <Handle
            at={toPx({ x: midX, y: frame.y1 })}
            label="Clip top (\\clip)"
            color="#e03131"
            cursor="ns-resize"
            onPointerDown={(e) => dragClipEdge(e, "y1")}
          />
          <Handle
            at={toPx({ x: midX, y: frame.y2 })}
            label="Clip bottom (\\clip)"
            color="#e03131"
            cursor="ns-resize"
            onPointerDown={(e) => dragClipEdge(e, "y2")}
          />
          {textWidth > 0 && (
            <>
              <Handle
                at={toPx({ x: xEdge, y: boxMidY })}
                label="Scale X (\\fscx, approximate)"
                color="#7048e8"
                cursor="ew-resize"
                onPointerDown={dragScaleX}
              />
              <Handle
                at={toPx({ x: boxMidX, y: yEdge })}
                label="Scale Y (\\fscy, approximate)"
                color="#7048e8"
                cursor="ns-resize"
                onPointerDown={dragScaleY}
              />
            </>
          )}
        </>
      )}

      {tool === "move" && currentMove && (
        <>
          <Handle
            at={toPx(currentMove.from)}
            label="Move start (\\move)"
            color="#1c7ed6"
            cursor="move"
            onPointerDown={(e) => dragMoveEnd(e, "from")}
          />
          <Handle
            at={toPx(currentMove.to)}
            label="Move end (\\move)"
            color="#f76707"
            cursor="move"
            onPointerDown={(e) => dragMoveEnd(e, "to")}
          />
        </>
      )}

      {(tool === "vectorClip" || tool === "drawing") && (
        <>
          <div
            role="presentation"
            onPointerDown={addPoint}
            style={{
              position: "absolute",
              inset: 0,
              pointerEvents: "auto",
              cursor: "crosshair",
            }}
          />
          {points.length > 1 && (
            <svg
              width="100%"
              height="100%"
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                overflow: "visible",
                pointerEvents: "none",
              }}
            >
              <polygon
                points={points
                  .map((p) => {
                    const px = toPx(p);
                    return `${px.x},${px.y}`;
                  })
                  .join(" ")}
                fill={
                  tool === "vectorClip"
                    ? "rgba(224, 49, 49, 0.15)"
                    : "rgba(112, 72, 232, 0.2)"
                }
                stroke={tool === "vectorClip" ? "#e03131" : "#7048e8"}
              />
            </svg>
          )}
          {points.map((p, index) => (
            <Handle
              key={index}
              at={toPx(p)}
              label={`Point ${index + 1}`}
              color={tool === "vectorClip" ? "#e03131" : "#7048e8"}
              cursor="move"
              onPointerDown={(e) => dragPoint(e, index)}
            />
          ))}
        </>
      )}

      <Group
        gap="xs"
        style={{ position: "absolute", top: 8, left: 8, pointerEvents: "auto" }}
      >
        <SegmentedControl
          size="xs"
          value={tool}
          data={TOOLS}
          onChange={(value) => selectTool(value as Tool)}
        />
        {tool === "move" && (
          <>
            <Button
              size="xs"
              variant="default"
              onClick={() => setMoveEdge("start")}
            >
              Start at playhead
            </Button>
            <Button
              size="xs"
              variant="default"
              onClick={() => setMoveEdge("end")}
            >
              End at playhead
            </Button>
            <Button
              size="xs"
              variant="default"
              disabled={!currentMove}
              onClick={() => onCommit(writeMove(item.text, null))}
            >
              Clear move
            </Button>
          </>
        )}
        {tool === "drag" && readTypesettingTags(item.text).clip && (
          <Button
            size="xs"
            variant="default"
            onClick={() =>
              onCommit(setClipInverse(item.text, !readClipInverse(item.text)))
            }
          >
            {readClipInverse(item.text) ? "Use \\clip" : "Use \\iclip"}
          </Button>
        )}
        {(tool === "vectorClip" || tool === "drawing") && (
          <>
            {tool === "vectorClip" ? (
              <>
                <Button
                  size="xs"
                  variant="default"
                  disabled={points.length < 3}
                  onClick={() => applyClip(false)}
                >
                  Apply clip
                </Button>
                <Button
                  size="xs"
                  variant="default"
                  disabled={points.length < 3}
                  onClick={() => applyClip(true)}
                >
                  Apply inverse clip
                </Button>
                <Button
                  size="xs"
                  variant="default"
                  disabled={!/\\i?clip\(/.test(item.text)}
                  onClick={clearClip}
                >
                  Clear clip
                </Button>
              </>
            ) : (
              <>
                <Button
                  size="xs"
                  variant="default"
                  disabled={points.length < 3}
                  onClick={applyDrawing}
                >
                  Apply drawing
                </Button>
                <Button
                  size="xs"
                  variant="default"
                  disabled={!/\\p[1-4]/.test(item.text)}
                  onClick={clearDrawing}
                >
                  Clear drawing
                </Button>
              </>
            )}
            <Button
              size="xs"
              variant="default"
              disabled={points.length === 0}
              onClick={() => setPoints((current) => current.slice(0, -1))}
            >
              Undo point
            </Button>
            <Button
              size="xs"
              variant="default"
              disabled={points.length === 0}
              onClick={() => setPoints([])}
            >
              Clear points
            </Button>
          </>
        )}
      </Group>
    </div>
  );
};
