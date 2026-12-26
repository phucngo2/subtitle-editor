import { useRef, useState, type PointerEvent } from "react";

type Offset = { x: number; y: number };
type Bounds = { minX: number; maxX: number; minY: number; maxY: number };

const ORIGIN: Offset = { x: 0, y: 0 };
const CONTROL_SELECTOR = "button";

// Keeps the whole dialog inside the viewport, with the header's top edge always reachable. If the dialog is taller than the viewport, the top edge wins.
const clampOffset = (value: Offset, bounds: Bounds): Offset => ({
  x: Math.max(bounds.minX, Math.min(bounds.maxX, value.x)),
  y: Math.max(bounds.minY, Math.min(bounds.maxY, value.y)),
});

// Works out how far the dialog can move from its un-dragged position, using the rendered rect at drag start.
const boundsFor = (element: HTMLElement, offset: Offset): Bounds => {
  const rect = element.getBoundingClientRect();
  const baseLeft = rect.left - offset.x;
  const baseTop = rect.top - offset.y;
  const baseRight = rect.right - offset.x;
  const baseBottom = rect.bottom - offset.y;
  return {
    minX: -baseLeft,
    maxX: window.innerWidth - baseRight,
    minY: -baseTop,
    maxY: window.innerHeight - baseBottom,
  };
};

// Lets a modal be dragged by its header with mouse, pen or touch. The offset resets when the modal opens, not while it animates closed.
// While dragging, the position is written straight to the modal element so the dialog doesn't re-render on every pointer move; the offset is committed to state on release.
export const useDraggableModal = (opened: boolean) => {
  const [offset, setOffset] = useState<Offset>(ORIGIN);
  const [wasOpened, setWasOpened] = useState(opened);
  const contentRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    pointerX: number;
    pointerY: number;
    origin: Offset;
    latest: Offset;
    bounds: Bounds | null;
  } | null>(null);

  if (opened !== wasOpened) {
    setWasOpened(opened);
    if (opened) setOffset(ORIGIN);
  }

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    // Let the close button and other header controls keep their own clicks.
    if ((event.target as HTMLElement).closest(CONTROL_SELECTOR)) return;
    const element = contentRef.current;
    drag.current = {
      pointerX: event.clientX,
      pointerY: event.clientY,
      origin: offset,
      latest: offset,
      bounds: element ? boundsFor(element, offset) : null,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const start = drag.current;
    if (!start) return;
    const raw = {
      x: start.origin.x + event.clientX - start.pointerX,
      y: start.origin.y + event.clientY - start.pointerY,
    };
    const latest = start.bounds ? clampOffset(raw, start.bounds) : raw;
    start.latest = latest;
    if (contentRef.current) {
      contentRef.current.style.translate = `${latest.x}px ${latest.y}px`;
    }
  };

  const endDrag = () => {
    const start = drag.current;
    if (!start) return;
    drag.current = null;
    setOffset(start.latest);
  };

  return {
    contentRef,
    // Applied with the CSS `translate` property so it doesn't clash with Mantine's open transition, which uses `transform`.
    contentStyle: { translate: `${offset.x}px ${offset.y}px` },
    headerProps: {
      onPointerDown,
      onPointerMove,
      onPointerUp: endDrag,
      onPointerCancel: endDrag,
      style: {
        cursor: "grab",
        touchAction: "none",
        userSelect: "none" as const,
      },
    },
  };
};
