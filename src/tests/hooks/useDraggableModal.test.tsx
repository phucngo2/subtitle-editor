import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useDraggableModal } from "../../hooks/useDraggableModal";

type Header = ReturnType<typeof useDraggableModal>["headerProps"];
type PointerArg = Parameters<Header["onPointerDown"]>[0];

const pointer = (clientX: number, clientY: number, target?: unknown) =>
  ({
    clientX,
    clientY,
    pointerId: 1,
    target: target ?? { closest: () => null },
    currentTarget: { setPointerCapture: vi.fn() },
  }) as unknown as PointerArg;

const committedTranslate = (result: {
  current: ReturnType<typeof useDraggableModal>;
}) => result.current.contentStyle.translate;

/** Stands in for the modal element, which the hook moves directly while dragging. */
const attachElement = (result: {
  current: ReturnType<typeof useDraggableModal>;
}) => {
  // Far from the viewport edges so the default tests never hit the clamp.
  const node = {
    style: { translate: "" },
    getBoundingClientRect: () =>
      ({ left: 100, top: 100, right: 500, bottom: 400 }) as DOMRect,
  };
  result.current.contentRef.current = node as unknown as HTMLDivElement;
  return node;
};

describe("useDraggableModal", () => {
  it("moves the element with the pointer and commits the offset on release", () => {
    const { result } = renderHook(() => useDraggableModal(true));
    const node = attachElement(result);
    const { onPointerDown, onPointerMove, onPointerUp } =
      result.current.headerProps;

    act(() => onPointerDown(pointer(100, 100)));
    act(() => onPointerMove(pointer(130, 90)));
    expect(node.style.translate).toBe("30px -10px");
    expect(committedTranslate(result)).toBe("0px 0px");

    act(() => onPointerUp());
    expect(committedTranslate(result)).toBe("30px -10px");
    act(() => onPointerMove(pointer(500, 500)));
    expect(node.style.translate).toBe("30px -10px");
  });

  it("starts the next drag from the previous offset", () => {
    const { result } = renderHook(() => useDraggableModal(true));
    attachElement(result);
    // Read handlers from the latest render so each drag sees the current offset.
    const header = () => result.current.headerProps;

    act(() => header().onPointerDown(pointer(0, 0)));
    act(() => header().onPointerMove(pointer(20, 20)));
    act(() => header().onPointerUp());
    act(() => header().onPointerDown(pointer(50, 50)));
    act(() => header().onPointerMove(pointer(60, 45)));
    act(() => header().onPointerUp());
    expect(committedTranslate(result)).toBe("30px 15px");
  });

  it("keeps the dialog inside the viewport while dragging", () => {
    const { result } = renderHook(() => useDraggableModal(true));
    const node = attachElement(result);
    // Rect at 100,100 to 500,400 (from attachElement) in a 1024x768 viewport (jsdom default).
    const { onPointerDown, onPointerMove, onPointerUp } =
      result.current.headerProps;

    act(() => onPointerDown(pointer(0, 0)));
    act(() => onPointerMove(pointer(-500, -500)));
    expect(node.style.translate).toBe("-100px -100px");
    act(() => onPointerMove(pointer(2000, 2000)));
    expect(node.style.translate).toBe("524px 368px");
    act(() => onPointerUp());
    expect(committedTranslate(result)).toBe("524px 368px");
  });

  it("does not start a drag from a header button", () => {
    const { result } = renderHook(() => useDraggableModal(true));
    const node = attachElement(result);
    const button = {
      closest: (selector: string) => (selector === "button" ? {} : null),
    };

    act(() => result.current.headerProps.onPointerDown(pointer(0, 0, button)));
    act(() => result.current.headerProps.onPointerMove(pointer(40, 40)));
    expect(node.style.translate).toBe("");
  });

  it("keeps the offset while closing and resets it when reopened", () => {
    const { result, rerender } = renderHook(
      ({ opened }) => useDraggableModal(opened),
      { initialProps: { opened: true } },
    );
    attachElement(result);
    const { onPointerDown, onPointerMove, onPointerUp } =
      result.current.headerProps;
    act(() => onPointerDown(pointer(0, 0)));
    act(() => onPointerMove(pointer(25, 25)));
    act(() => onPointerUp());

    rerender({ opened: false });
    expect(committedTranslate(result)).toBe("25px 25px");

    rerender({ opened: true });
    expect(committedTranslate(result)).toBe("0px 0px");
  });
});
