import { useRef, useState, type PointerEvent } from "react";

type Offset = { x: number; y: number };

const ORIGIN: Offset = { x: 0, y: 0 };
const CONTROL_SELECTOR = "button";

// Lets a modal be dragged by its header with mouse, pen or touch. The offset resets when the modal opens, not while it animates closed.
export const useDraggableModal = (opened: boolean) => {
  const [offset, setOffset] = useState<Offset>(ORIGIN);
  const [wasOpened, setWasOpened] = useState(opened);
  const drag = useRef<{
    pointerX: number;
    pointerY: number;
    origin: Offset;
  } | null>(null);

  if (opened !== wasOpened) {
    setWasOpened(opened);
    if (opened) setOffset(ORIGIN);
  }

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    // Let the close button and other header controls keep their own clicks.
    if ((event.target as HTMLElement).closest(CONTROL_SELECTOR)) return;
    drag.current = {
      pointerX: event.clientX,
      pointerY: event.clientY,
      origin: offset,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const start = drag.current;
    if (!start) return;
    setOffset({
      x: start.origin.x + event.clientX - start.pointerX,
      y: start.origin.y + event.clientY - start.pointerY,
    });
  };

  const endDrag = () => {
    drag.current = null;
  };

  return {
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
