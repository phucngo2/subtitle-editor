import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createStore, Provider } from "jotai";
import { describe, expect, it, vi } from "vitest";
import { theme } from "@/config/theme";
import { LeadInOutForm } from "@/modules/tools/components/LeadInOutForm";
import { createSubtitleItem } from "@/modules/ass/utils/ass";
import { leadInAtom, leadOutAtom } from "@/modules/settings/state/preferences";
import type { SubtitleItem } from "@/modules/ass/utils/types";

const events: SubtitleItem[] = [
  createSubtitleItem({ id: "a", start: 1000, end: 2000, text: "One" }),
  createSubtitleItem({ id: "b", start: 3000, end: 4000, text: "Two" }),
];

const renderForm = (
  options: {
    leadIn?: number;
    leadOut?: number;
    selectedIds?: string[];
  } = {},
) => {
  const store = createStore();
  store.set(leadInAtom, options.leadIn ?? 0);
  store.set(leadOutAtom, options.leadOut ?? 0);
  const onApply = vi.fn();
  const onClose = vi.fn();
  render(
    <Provider store={store}>
      <MantineProvider theme={theme}>
        <LeadInOutForm
          events={events}
          selectedIds={options.selectedIds ?? ["a"]}
          onApply={onApply}
          onClose={onClose}
        />
      </MantineProvider>
    </Provider>,
  );
  return { onApply, onClose };
};

const leadInInput = () => screen.getByRole("textbox", { name: "Lead in" });
const applyButton = () =>
  screen.getByRole("button", { name: "Apply" }) as HTMLButtonElement;

describe("LeadInOutForm", () => {
  it("starts from the saved lead-in and lead-out preferences", () => {
    renderForm({ leadIn: 150, leadOut: 75 });

    expect((leadInInput() as HTMLInputElement).value).toBe("150 ms");
    expect(
      (screen.getByRole("textbox", { name: "Lead out" }) as HTMLInputElement)
        .value,
    ).toBe("75 ms");
  });

  it("extends the start of the selected subtitles and applies it as one list", async () => {
    const { onApply, onClose } = renderForm();

    expect(applyButton().disabled).toBe(true);
    await userEvent.clear(leadInInput());
    await userEvent.type(leadInInput(), "300");
    await userEvent.click(applyButton());

    const [first, second] = onApply.mock.calls[0][0] as SubtitleItem[];
    expect(first.start).toBe(700);
    expect(second.start).toBe(3000);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("uses the scope to decide which subtitles are affected", async () => {
    const { onApply } = renderForm({ selectedIds: ["b"] });

    expect(screen.getByText("1 subtitle(s) will be affected.")).toBeTruthy();
    await userEvent.click(screen.getByText("All"));
    expect(screen.getByText("2 subtitle(s) will be affected.")).toBeTruthy();

    await userEvent.clear(leadInInput());
    await userEvent.type(leadInInput(), "100");
    await userEvent.click(applyButton());

    const [first, second] = onApply.mock.calls[0][0] as SubtitleItem[];
    expect(first.start).toBe(900);
    expect(second.start).toBe(2900);
  });

  it("disables Apply when both lead values are zero", async () => {
    renderForm({ leadIn: 200 });

    await userEvent.clear(leadInInput());

    expect(applyButton().disabled).toBe(true);
  });

  it("closes without applying when cancelled", async () => {
    const { onApply, onClose } = renderForm({ leadIn: 200 });

    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(onApply).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
