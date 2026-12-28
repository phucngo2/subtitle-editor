import { MantineProvider } from "@mantine/core";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { KaraokeBar } from "@/modules/karaoke/components/KaraokeBar";
import { theme } from "@/config/theme";
import { createSubtitleItem } from "@/modules/ass/utils/ass";

const makeTap = (session: { lineId: string; endsMs: number[] } | null) => ({
  session,
  start: vi.fn(),
  mark: vi.fn(),
  undo: vi.fn(),
  apply: vi.fn(),
  cancel: vi.fn(),
  replay: vi.fn(),
});

const renderBar = (
  text: string,
  enabled = true,
  tap: ReturnType<typeof makeTap> | undefined = undefined,
) => {
  const props = {
    enabled,
    tap,
    canTap: true,
    onToggle: vi.fn(),
    item: createSubtitleItem({ id: "a", start: 1000, end: 3000, text }),
    onCommit: vi.fn(),
    onPlay: vi.fn(),
  };
  render(
    <MantineProvider theme={theme}>
      <KaraokeBar {...props} />
    </MantineProvider>,
  );
  return props;
};

const button = (name: string) =>
  screen.getByRole("button", { name }) as HTMLButtonElement;

describe("KaraokeBar", () => {
  it("keeps Join and Split off until karaoke mode is on", () => {
    const props = renderBar("{\\k10}a{\\k20}b", false);
    expect(button("Join").disabled).toBe(true);
    expect(button("Split").disabled).toBe(true);
    // With karaoke off there is nothing to show, so the syllable box is not drawn.
    expect(screen.queryByRole("listbox", { name: "Syllables" })).toBeNull();
    fireEvent.click(button("Karaoke"));
    expect(props.onToggle).toHaveBeenCalled();
  });

  it("selects syllables with Shift, plays them and joins them", () => {
    const props = renderBar("{\\k10}a{\\k20}b{\\k30}c");
    const [, second, third] = within(
      screen.getByRole("listbox", { name: "Syllables" }),
    ).getAllByRole("button");
    fireEvent.click(second);
    fireEvent.click(third, { shiftKey: true });
    expect(props.onPlay).toHaveBeenLastCalledWith({ start: 1100, end: 1600 });
    fireEvent.click(button("Join"));
    expect(props.onCommit).toHaveBeenCalledWith("{\\k10}a{\\k50}bc", undefined);
  });

  it("splits a plain line at spaces, edits the splits and commits them on Accept", () => {
    const props = renderBar("ab cd");
    fireEvent.click(button("Split"));
    // Splitting before "d" and removing the split at the space leaves "ab c" and "d".
    fireEvent.click(screen.getByText("d"));
    fireEvent.click(
      screen.getByRole("button", {
        name: "Remove the split before syllable 2",
      }),
    );
    expect(props.onCommit).not.toHaveBeenCalled();
    fireEvent.click(button("Accept"));
    expect(props.onCommit).toHaveBeenCalledWith("{\\k160}ab c{\\k40}d");
  });

  it("discards pending splits on Cancel", () => {
    const props = renderBar("{\\k100}abc");
    fireEvent.click(button("Split"));
    fireEvent.click(screen.getByText("c"));
    fireEvent.click(button("Cancel"));
    expect(props.onCommit).not.toHaveBeenCalled();
    expect(button("Split").disabled).toBe(false);
  });

  it("starts tap timing and shows the marks while it runs", () => {
    const idle = makeTap(null);
    const { item } = renderBar("{\\k10}a{\\k20}b", true, idle);
    fireEvent.click(button("Tap"));
    expect(idle.start).toHaveBeenCalledWith(item);
  });

  it("marks, undoes and applies during a tap session", () => {
    const running = makeTap({ lineId: "a", endsMs: [150] });
    renderBar("{\\k10}a{\\k20}b", true, running);
    expect(screen.getByText("0.15 s")).toBeTruthy();
    // Join and Split give way to the tap controls until the session ends.
    expect(screen.queryByRole("button", { name: "Join" })).toBeNull();
    fireEvent.click(button("Mark"));
    fireEvent.click(button("Undo"));
    fireEvent.click(button("Apply"));
    expect(running.mark).toHaveBeenCalled();
    expect(running.undo).toHaveBeenCalled();
    expect(running.apply).toHaveBeenCalled();
  });
});
