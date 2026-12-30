import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createStore, Provider } from "jotai";
import { describe, expect, it, vi } from "vitest";
import { theme } from "@/config/theme";
import { TimingPostProcessForm } from "@/modules/tools/components/TimingPostProcessForm";
import { createSubtitleItem } from "@/modules/ass/utils/ass";
import { leadInAtom, leadOutAtom } from "@/modules/settings/state/preferences";
import type { SubtitleItem } from "@/modules/ass/utils/types";

const events: SubtitleItem[] = [
  createSubtitleItem({ id: "a", start: 1000, end: 2000, text: "One" }),
  createSubtitleItem({ id: "b", start: 2200, end: 3000, text: "Two" }),
];

const renderForm = () => {
  const store = createStore();
  store.set(leadInAtom, 0);
  store.set(leadOutAtom, 0);
  render(
    <Provider store={store}>
      <MantineProvider theme={theme}>
        <TimingPostProcessForm
          events={events}
          selectedIds={["a", "b"]}
          onApply={vi.fn()}
          onClose={vi.fn()}
        />
      </MantineProvider>
    </Provider>,
  );
};

const applyButton = () =>
  screen.getByRole("button", { name: "Apply" }) as HTMLButtonElement;

describe("TimingPostProcessForm empty numeric fields", () => {
  it("treats an emptied lead-in or lead-out as zero and disables Apply", async () => {
    renderForm();
    const leadIn = screen.getByRole("textbox", { name: "Lead in" });
    const leadOut = screen.getByRole("textbox", { name: "Lead out" });

    await userEvent.type(leadIn, "300");
    expect(applyButton().disabled).toBe(false);
    await userEvent.clear(leadIn);
    expect(applyButton().disabled).toBe(true);

    await userEvent.type(leadOut, "400");
    expect(applyButton().disabled).toBe(false);
    await userEvent.clear(leadOut);
    expect(applyButton().disabled).toBe(true);
  });

  it("treats an emptied maximum gap as zero", async () => {
    renderForm();

    await userEvent.click(
      screen.getByRole("switch", {
        name: /Make adjacent subtitles continuous/,
      }),
    );
    const maxGap = screen.getByRole("textbox", { name: "Maximum gap" });
    await userEvent.clear(maxGap);

    expect((maxGap as HTMLInputElement).value).toBe("0 ms");
  });
});
