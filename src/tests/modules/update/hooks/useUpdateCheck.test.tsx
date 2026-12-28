import { renderHook, waitFor } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useUpdateCheck } from "@/modules/update/hooks/useUpdateCheck";
import { updateCheckEnabledAtom } from "@/modules/update/state/update";
import { checkForUpdate } from "@/modules/update/utils/update";

vi.mock("@/modules/update/utils/update", () => ({
  checkForUpdate: vi.fn(async () => null),
}));

describe("useUpdateCheck", () => {
  beforeEach(() => {
    vi.mocked(checkForUpdate).mockClear();
  });

  it("does not check for updates when the setting is off", async () => {
    const store = createStore();
    store.set(updateCheckEnabledAtom, false);
    const wrapper = ({ children }: { children: ReactNode }) => (
      <Provider store={store}>{children}</Provider>
    );

    renderHook(() => useUpdateCheck(), { wrapper });

    await waitFor(() => expect(checkForUpdate).not.toHaveBeenCalled());
  });

  it("checks for updates when the setting is on", async () => {
    const store = createStore();
    store.set(updateCheckEnabledAtom, true);
    const wrapper = ({ children }: { children: ReactNode }) => (
      <Provider store={store}>{children}</Provider>
    );

    renderHook(() => useUpdateCheck(), { wrapper });

    await waitFor(() => expect(checkForUpdate).toHaveBeenCalledTimes(1));
  });
});
