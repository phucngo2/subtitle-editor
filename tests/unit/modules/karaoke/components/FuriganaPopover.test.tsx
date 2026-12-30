import { MantineProvider } from "@mantine/core";
import { fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import { FuriganaPopover } from "@/modules/karaoke/components/FuriganaPopover";
import { theme } from "@/config/theme";

const renderPopover = (text: string, selection: [number, number]) => {
  const textareaRef = createRef<HTMLTextAreaElement>();
  const onCommit = vi.fn();
  render(
    <MantineProvider theme={theme}>
      <textarea ref={textareaRef} defaultValue={text} />
      <FuriganaPopover
        disabled={false}
        textareaRef={textareaRef}
        text={text}
        durationMs={2000}
        onCommit={onCommit}
      />
    </MantineProvider>,
  );
  textareaRef.current?.setSelectionRange(...selection);
  fireEvent.click(screen.getByRole("button", { name: "Furigana" }));
  return onCommit;
};

describe("FuriganaPopover", () => {
  it("adds a reading to the selected text when Enter is pressed", async () => {
    const onCommit = renderPopover("今日は晴れです", [3, 5]);
    const input = await screen.findByRole("textbox", { name: "Reading" });
    fireEvent.change(input, { target: { value: "はれ" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onCommit).toHaveBeenCalledWith(
      "{\\k86}今日は{\\k57}晴れ|はれ{\\k57}です",
    );
  });

  it("edits the reading under the cursor and can remove it", async () => {
    const onCommit = renderPopover("{\\k50}明日|あした{\\k10}は", [7, 7]);
    const input = await screen.findByRole("textbox", { name: "Reading" });
    expect((input as HTMLInputElement).value).toBe("あした");
    // The popover is still mid-transition in jsdom, so its buttons are found by their text.
    fireEvent.click(screen.getByText("Remove"));
    expect(onCommit).toHaveBeenCalledWith("{\\k50}明日{\\k10}は");
  });

  it("explains what to do when nothing is selected", async () => {
    renderPopover("plain text", [2, 2]);
    expect(
      await screen.findByText(/Select the text that needs a reading/),
    ).toBeTruthy();
  });
});
