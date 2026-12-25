import { MantineProvider } from "@mantine/core";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { theme } from "../../config/theme";
import { EditorScreen } from "../../screens/editor/EditorScreen";
import { useEditorShortcuts } from "../../screens/editor/hooks/useEditorShortcuts";
import { useMediaPlayback } from "../../screens/editor/hooks/useMediaPlayback";
import { useSubtitleEditing } from "../../screens/editor/hooks/useSubtitleEditing";
import { useTimeline } from "../../screens/editor/hooks/useTimeline";

vi.mock("../../screens/editor/hooks/useMediaPlayback", () => ({
  useMediaPlayback: vi.fn(),
}));
vi.mock("../../screens/editor/hooks/useSubtitleEditing", () => ({
  useSubtitleEditing: vi.fn(),
}));
vi.mock("../../screens/editor/hooks/useTimeline", () => ({
  useTimeline: vi.fn(),
}));
vi.mock("../../screens/editor/hooks/useEditorShortcuts", () => ({
  useEditorShortcuts: vi.fn(),
}));
// The groups are exercised by their own tests; here we only check the screen composes them.
vi.mock("../../screens/editor/components/EditorToolbar", () => ({
  EditorToolbar: () => <div>Toolbar stub</div>,
}));
vi.mock("../../screens/editor/components/MediaPlayerGroup", () => ({
  MediaPlayerGroup: () => <div>Media group stub</div>,
}));
vi.mock("../../screens/editor/components/TimelineGroup", () => ({
  TimelineGroup: () => <div>Timeline group stub</div>,
}));
vi.mock("../../screens/editor/components/TextEditorGroup", () => ({
  TextEditorGroup: () => <div>Text group stub</div>,
}));
vi.mock("../../screens/editor/components/SubtitleListGroup", () => ({
  SubtitleListGroup: () => <div>List group stub</div>,
}));

const renderScreen = () =>
  render(
    <MantineProvider theme={theme}>
      <EditorScreen />
    </MantineProvider>,
  );

const splitter = () =>
  screen.getByRole("separator", { name: "Resize video area" });

describe("EditorScreen", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useMediaPlayback).mockReturnValue(
      {} as ReturnType<typeof useMediaPlayback>,
    );
    vi.mocked(useSubtitleEditing).mockReturnValue(
      {} as ReturnType<typeof useSubtitleEditing>,
    );
    vi.mocked(useTimeline).mockReturnValue(
      {} as ReturnType<typeof useTimeline>,
    );
    // jsdom lacks pointer capture, which the splitter uses while dragging.
    Element.prototype.setPointerCapture = vi.fn();
    Element.prototype.releasePointerCapture = vi.fn();
    Element.prototype.hasPointerCapture = vi.fn(() => true);
  });

  it("composes the toolbar and all editor groups and wires the editor hooks", () => {
    renderScreen();

    expect(screen.getByText("Toolbar stub")).toBeTruthy();
    expect(screen.getByText("Media group stub")).toBeTruthy();
    expect(screen.getByText("Timeline group stub")).toBeTruthy();
    expect(screen.getByText("Text group stub")).toBeTruthy();
    expect(screen.getByText("List group stub")).toBeTruthy();
    expect(useEditorShortcuts).toHaveBeenCalledOnce();
  });

  it("starts the video at half width and resizes it with the arrow keys within bounds", () => {
    renderScreen();
    expect(splitter().getAttribute("aria-valuenow")).toBe("50");

    fireEvent.keyDown(splitter(), { key: "ArrowRight" });
    expect(splitter().getAttribute("aria-valuenow")).toBe("52");

    fireEvent.keyDown(splitter(), { key: "ArrowLeft" });
    fireEvent.keyDown(splitter(), { key: "ArrowLeft" });
    expect(splitter().getAttribute("aria-valuenow")).toBe("48");

    for (let i = 0; i < 40; i++)
      fireEvent.keyDown(splitter(), { key: "ArrowRight" });
    expect(splitter().getAttribute("aria-valuenow")).toBe("80");

    for (let i = 0; i < 40; i++)
      fireEvent.keyDown(splitter(), { key: "ArrowLeft" });
    expect(splitter().getAttribute("aria-valuenow")).toBe("20");
  });

  it("sets the video share from the pointer position while dragging", () => {
    const { container } = renderScreen();
    const layout = container.querySelector(".editor-layout") as HTMLElement;
    vi.spyOn(layout, "getBoundingClientRect").mockReturnValue({
      left: 100,
      width: 1000,
    } as DOMRect);

    fireEvent.pointerDown(splitter(), { pointerId: 1 });
    fireEvent.pointerMove(splitter(), { pointerId: 1, clientX: 400 });

    expect(splitter().getAttribute("aria-valuenow")).toBe("30");
  });

  it("ignores pointer movement when the splitter is not being dragged", () => {
    renderScreen();
    Element.prototype.hasPointerCapture = vi.fn(() => false);

    fireEvent.pointerMove(splitter(), { pointerId: 1, clientX: 900 });

    expect(splitter().getAttribute("aria-valuenow")).toBe("50");
  });
});
