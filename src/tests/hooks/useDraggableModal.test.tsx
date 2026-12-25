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

const translateOf = (result: {
  current: ReturnType<typeof useDraggableModal>;
}) => result.current.contentStyle.translate;

describe("useDraggableModal", () => {
  it("moves the modal by the pointer delta and stops when released", () => {
    const { result } = renderHook(() => useDraggableModal(true));
    const { onPointerDown, onPointerMove, onPointerUp } =
      result.current.headerProps;

    act(() => onPointerDown(pointer(100, 100)));
    act(() => onPointerMove(pointer(130, 90)));
    expect(translateOf(result)).toBe("30px -10px");

    act(() => onPointerUp());
    act(() => onPointerMove(pointer(500, 500)));
    expect(translateOf(result)).toBe("30px -10px");
  });

  it("starts the next drag from the previous offset", () => {
    const { result } = renderHook(() => useDraggableModal(true));
    // Read handlers from the latest render so each drag sees the current offset.
    const header = () => result.current.headerProps;

    act(() => header().onPointerDown(pointer(0, 0)));
    act(() => header().onPointerMove(pointer(20, 20)));
    act(() => header().onPointerUp());
    act(() => header().onPointerDown(pointer(50, 50)));
    act(() => header().onPointerMove(pointer(60, 45)));
    expect(translateOf(result)).toBe("30px 15px");
  });

  it("does not start a drag from a header button", () => {
    const { result } = renderHook(() => useDraggableModal(true));
    const button = {
      closest: (selector: string) => (selector === "button" ? {} : null),
    };

    act(() => result.current.headerProps.onPointerDown(pointer(0, 0, button)));
    act(() => result.current.headerProps.onPointerMove(pointer(40, 40)));
    expect(translateOf(result)).toBe("0px 0px");
  });

  it("keeps the offset while closing and resets it when reopened", () => {
    const { result, rerender } = renderHook(
      ({ opened }) => useDraggableModal(opened),
      { initialProps: { opened: true } },
    );
    const { onPointerDown, onPointerMove } = result.current.headerProps;
    act(() => onPointerDown(pointer(0, 0)));
    act(() => onPointerMove(pointer(25, 25)));

    rerender({ opened: false });
    expect(translateOf(result)).toBe("25px 25px");

    rerender({ opened: true });
    expect(translateOf(result)).toBe("0px 0px");
  });
});
