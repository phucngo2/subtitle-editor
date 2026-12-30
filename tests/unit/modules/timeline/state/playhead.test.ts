import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
  getPlayheadMs,
  setPlayheadMs,
  usePlayheadMs,
} from "@/modules/timeline/state/playhead";

afterEach(() => {
  // The playhead is module state, so each test starts from zero.
  setPlayheadMs(0);
});

describe("playhead", () => {
  it("re-renders subscribers only when the position actually changes", () => {
    let renders = 0;
    const { result } = renderHook(() => {
      renders += 1;
      return usePlayheadMs();
    });
    const initialRenders = renders;

    act(() => setPlayheadMs(1500));
    expect(getPlayheadMs()).toBe(1500);
    expect(result.current).toBe(1500);
    expect(renders).toBe(initialRenders + 1);

    act(() => setPlayheadMs(1500));
    expect(renders).toBe(initialRenders + 1);
  });

  it("stops updating a component after it unmounts", () => {
    const { result, unmount } = renderHook(() => usePlayheadMs());
    unmount();
    act(() => setPlayheadMs(900));
    expect(getPlayheadMs()).toBe(900);
    expect(result.current).toBe(0);
  });
});
