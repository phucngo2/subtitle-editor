import { act, renderHook } from "@testing-library/react";
import { createStore, Provider } from "jotai";
import type { PropsWithChildren } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useAutosave } from "@/modules/ass/hooks/useAutosave";
import { scriptAtom } from "@/modules/ass/state/script";
import { AUTOSAVE_KEY } from "@/modules/ass/utils/autosave";
import {
  autosaveEnabledAtom,
  autosaveIntervalAtom,
} from "@/modules/settings/state/preferences";

afterEach(() => {
  vi.useRealTimers();
  localStorage.removeItem(AUTOSAVE_KEY);
  localStorage.removeItem("backup.enabled");
  localStorage.removeItem("backup.intervalSeconds");
});

describe("useAutosave settings", () => {
  it("uses the configured interval and retains recovery data when disabled", () => {
    vi.useFakeTimers();
    const store = createStore();
    store.set(autosaveIntervalAtom, 10);
    store.set(scriptAtom, (script) => ({
      ...script,
      info: { ...script.info, Title: "changed" },
    }));
    const wrapper = ({ children }: PropsWithChildren) => (
      <Provider store={store}>{children}</Provider>
    );
    const { unmount } = renderHook(useAutosave, { wrapper });

    act(() => vi.advanceTimersByTime(9999));
    expect(localStorage.getItem(AUTOSAVE_KEY)).toBeNull();
    act(() => vi.advanceTimersByTime(1));
    const saved = localStorage.getItem(AUTOSAVE_KEY);
    expect(saved).toContain("changed");

    act(() => store.set(autosaveEnabledAtom, false));
    act(() =>
      store.set(scriptAtom, (script) => ({
        ...script,
        info: { ...script.info, Title: "newer" },
      })),
    );
    act(() => vi.advanceTimersByTime(30000));
    expect(localStorage.getItem(AUTOSAVE_KEY)).toBe(saved);

    act(() => store.set(autosaveIntervalAtom, 20));
    act(() => store.set(autosaveEnabledAtom, true));
    act(() => vi.advanceTimersByTime(19999));
    expect(localStorage.getItem(AUTOSAVE_KEY)).toBe(saved);
    act(() => vi.advanceTimersByTime(1));
    expect(localStorage.getItem(AUTOSAVE_KEY)).toContain("newer");
    unmount();
  });
});
