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
  createSubtitleItem({ id: "c", start: 5000, end: 6000, text: "Three" }),
];

const renderForm = (selectedIds: string[] = ["a", "b"]) => {
  const store = createStore();
  store.set(leadInAtom, 0);
  store.set(leadOutAtom, 0);
  const onApply = vi.fn();
  const onClose = vi.fn();
  render(
    <Provider store={store}>
      <MantineProvider theme={theme}>
        <TimingPostProcessForm
          events={events}
          selectedIds={selectedIds}
          onApply={onApply}
          onClose={onClose}
        />
      </MantineProvider>
    </Provider>,
  );
  return { onApply, onClose };
};

const applyButton = () =>
  screen.getByRole("button", { name: "Apply" }) as HTMLButtonElement;

const continuousSwitch = () =>
  screen.getByRole("switch", { name: /Make adjacent subtitles continuous/ });

describe("TimingPostProcessForm", () => {
  it("applies lead-in and lead-out to the affected subtitles", async () => {
    const { onApply, onClose } = renderForm();

    expect(applyButton().disabled).toBe(true);
    await userEvent.type(
      screen.getByRole("textbox", { name: "Lead out" }),
      "400",
    );
    await userEvent.click(applyButton());

    const next = onApply.mock.calls[0][0] as SubtitleItem[];
    // The lead-out stops before the next subtitle, which starts at 2200.
    expect(next[0].end).toBe(2200);
    expect(next[1].end).toBe(3400);
    expect(next[2]).toEqual(events[2]);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes small gaps between adjacent selected subtitles so they touch", async () => {
    const { onApply } = renderForm();

    await userEvent.click(continuousSwitch());
    expect(screen.getByRole("textbox", { name: "Maximum gap" })).toBeTruthy();
    expect(screen.getByText("Boundary position: 50%")).toBeTruthy();
    expect(applyButton().disabled).toBe(false);
    await userEvent.click(applyButton());

    const [first, second] = onApply.mock.calls[0][0] as SubtitleItem[];
    expect(first.end).toBe(second.start);
  });

  it("moves the boundary position with the slider", async () => {
    renderForm();

    await userEvent.click(continuousSwitch());
    const slider = screen.getByRole("slider");
    slider.focus();
    await userEvent.keyboard("{ArrowRight}");

    expect(screen.getByText("Boundary position: 55%")).toBeTruthy();
  });

  it("does not show continuity settings until the option is enabled", () => {
    renderForm();

    expect(screen.queryByRole("textbox", { name: "Maximum gap" })).toBeNull();
    expect(screen.queryByText(/Boundary position/)).toBeNull();
  });
});
