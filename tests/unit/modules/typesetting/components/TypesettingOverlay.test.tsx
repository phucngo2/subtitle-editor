import { MantineProvider } from "@mantine/core";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { theme } from "@/config/theme";
import { createEmptyScript, createSubtitleItem } from "@/modules/ass/utils/ass";
import type { AssScript, SubtitleItem } from "@/modules/ass/utils/types";
import { setPlayheadMs } from "@/modules/timeline/state/playhead";
import { TypesettingOverlay } from "@/modules/typesetting/components/TypesettingOverlay";
import {
  readTypesettingTags,
  writeTypesettingTags,
} from "@/modules/typesetting/utils/typesetting";
import { readMove } from "@/modules/typesetting/utils/shapes";

// The overlay maps screen pixels to PlayRes units: a 960×540 picture shows a 1920×1080 frame,
// so one screen pixel is two PlayRes units.
const PICTURE_PX = { width: 960, height: 540 };
const PX_TO_UNITS = 2;

let video: HTMLVideoElement;

const makeVideo = () => {
  const element = document.createElement("video");
  Object.defineProperty(element, "clientWidth", { value: PICTURE_PX.width });
  Object.defineProperty(element, "clientHeight", { value: PICTURE_PX.height });
  element.dataset.displayWidth = "1920";
  element.dataset.displayHeight = "1080";
  return element;
};

const makeScript = (): AssScript => createEmptyScript();

const makeItem = (text: string, overrides: Partial<SubtitleItem> = {}) =>
  createSubtitleItem({
    id: "line-1",
    start: 1000,
    end: 3000,
    text,
    ...overrides,
  });

type Props = {
  item: SubtitleItem;
  onCommit?: (text: string) => void;
  script?: AssScript;
};

// Renders with the video element as the ref target, so the overlay can measure it.
const renderWithVideo = (props: Props) => {
  const ref = { current: video };
  return render(
    <MantineProvider theme={theme}>
      <TypesettingOverlay
        videoRef={ref}
        script={props.script ?? makeScript()}
        item={props.item}
        onCommit={props.onCommit ?? vi.fn()}
      />
    </MantineProvider>,
  );
};

const handle = (label: string) => screen.getByRole("button", { name: label });

/** Presses on a handle, moves the pointer on the window, and releases it. */
const dragHandle = (
  label: string,
  from: { x: number; y: number },
  to: { x: number; y: number },
) => {
  fireEvent.pointerDown(handle(label), { clientX: from.x, clientY: from.y });
  fireEvent.pointerMove(window, { clientX: to.x, clientY: to.y });
  fireEvent.pointerUp(window, { clientX: to.x, clientY: to.y });
};

/** Pointer position in screen pixels for a PlayRes point, given the 960×540 overlay at the origin. */
const px = (units: number) => units / PX_TO_UNITS;

beforeEach(() => {
  video = makeVideo();
  vi.spyOn(HTMLDivElement.prototype, "getBoundingClientRect").mockReturnValue({
    left: 0,
    top: 0,
    width: PICTURE_PX.width,
    height: PICTURE_PX.height,
    right: PICTURE_PX.width,
    bottom: PICTURE_PX.height,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  } as DOMRect);
  // Canvas text metrics are unavailable in jsdom, so the measured width is faked.
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    font: "",
    measureText: () => ({ width: 200 }),
  } as unknown as CanvasRenderingContext2D);
});

afterEach(() => {
  vi.restoreAllMocks();
  setPlayheadMs(0);
});

describe("TypesettingOverlay", () => {
  it("renders nothing until the video has a measurable picture", () => {
    const empty = document.createElement("video");
    const { container } = render(
      <MantineProvider theme={theme}>
        <TypesettingOverlay
          videoRef={{ current: empty }}
          script={makeScript()}
          item={makeItem("Hello")}
          onCommit={vi.fn()}
        />
      </MantineProvider>,
    );

    expect(container.querySelector(".typesetting-overlay")).toBeNull();
  });

  it("shows position, origin, rotation and clip handles for the tags in the line", () => {
    renderWithVideo({
      item: makeItem("{\\pos(960,540)\\org(100,100)\\frz30}Hello"),
    });

    expect(handle("Position (\\\\pos)")).toBeTruthy();
    expect(handle("Origin (\\\\org)")).toBeTruthy();
    expect(handle("Rotation (\\\\frz)")).toBeTruthy();
    expect(handle("Clip left (\\\\clip)")).toBeTruthy();
    expect(handle("Clip bottom (\\\\clip)")).toBeTruthy();
    expect(handle("Scale X (\\\\fscx, approximate)")).toBeTruthy();
    expect(handle("Scale Y (\\\\fscy, approximate)")).toBeTruthy();
  });

  it("omits the origin and rotation handles when the line has no such tags", () => {
    renderWithVideo({ item: makeItem("Hello") });

    expect(
      screen.queryByRole("button", { name: "Origin (\\\\org)" }),
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Rotation (\\\\frz)" }),
    ).toBeNull();
  });

  it("moves the position by the pointer distance and commits it on release", () => {
    const onCommit = vi.fn();
    renderWithVideo({
      item: makeItem("{\\pos(960,400)}Hello"),
      onCommit,
    });

    dragHandle(
      "Position (\\\\pos)",
      { x: px(960), y: px(400) },
      { x: px(960) + 30, y: px(400) + 15 },
    );

    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(readTypesettingTags(onCommit.mock.calls[0][0]).pos).toEqual({
      x: 960 + 60,
      y: 400 + 30,
    });
  });

  it("does not commit a drag that never moved", () => {
    const onCommit = vi.fn();
    renderWithVideo({ item: makeItem("{\\pos(960,400)}Hello"), onCommit });

    dragHandle("Position (\\\\pos)", { x: 480, y: 200 }, { x: 480, y: 200 });

    expect(onCommit).not.toHaveBeenCalled();
  });

  it("ignores pointer moves after the drag has been released", () => {
    const onCommit = vi.fn();
    renderWithVideo({ item: makeItem("{\\pos(960,400)}Hello"), onCommit });

    dragHandle("Position (\\\\pos)", { x: 480, y: 200 }, { x: 490, y: 200 });
    fireEvent.pointerMove(window, { clientX: 600, clientY: 200 });

    expect(onCommit).toHaveBeenCalledTimes(1);
  });

  it("clamps a clip edge so the clip rectangle never inverts", () => {
    const onCommit = vi.fn();
    renderWithVideo({
      item: makeItem("{\\clip(0,0,1920,1080)}Hello"),
      onCommit,
    });

    dragHandle("Clip left (\\\\clip)", { x: 0, y: 270 }, { x: 1000, y: 270 });

    const clip = readTypesettingTags(onCommit.mock.calls[0][0]).clip;
    expect(clip).toEqual({ x1: 1919, y1: 0, x2: 1920, y2: 1080 });
  });

  it("moves a clip edge outward and writes the new clip rectangle", () => {
    const onCommit = vi.fn();
    renderWithVideo({
      item: makeItem("{\\clip(480,200,1440,880)}Hello"),
      onCommit,
    });

    dragHandle("Clip top (\\\\clip)", { x: 480, y: 100 }, { x: 480, y: 90 });

    expect(readTypesettingTags(onCommit.mock.calls[0][0]).clip).toEqual({
      x1: 480,
      y1: 180,
      x2: 1440,
      y2: 880,
    });
  });

  it("rotates the line to face the pointer from the rotation centre", () => {
    const onCommit = vi.fn();
    renderWithVideo({
      item: makeItem("{\\pos(960,540)\\frz0}Hello"),
      onCommit,
    });

    // Pointer 100 units left of the centre gives a 90 degree rotation.
    dragHandle(
      "Rotation (\\\\frz)",
      { x: px(960), y: px(540) },
      { x: px(860), y: px(540) },
    );

    expect(readTypesettingTags(onCommit.mock.calls[0][0]).frz).toBe(90);
  });

  it("scales the text horizontally from the box edge handle", () => {
    const onCommit = vi.fn();
    renderWithVideo({
      item: makeItem("{\\pos(960,400)}Hello"),
      onCommit,
    });

    // Alignment 2 grows the box to the right by twice the pointer distance in PlayRes units.
    dragHandle(
      "Scale X (\\\\fscx, approximate)",
      { x: 480, y: 200 },
      { x: 528, y: 200 },
    );

    expect(readTypesettingTags(onCommit.mock.calls[0][0]).fscx).toBe(196);
  });

  it("scales the text vertically, never below 1 percent", () => {
    const onCommit = vi.fn();
    renderWithVideo({
      item: makeItem("{\\pos(960,400)}Hello"),
      onCommit,
    });

    dragHandle(
      "Scale Y (\\\\fscy, approximate)",
      { x: 480, y: 200 },
      { x: 480, y: 800 },
    );

    expect(readTypesettingTags(onCommit.mock.calls[0][0]).fscy).toBe(1);
  });

  it("hides the scale handles when there is no visible text to measure", () => {
    renderWithVideo({ item: makeItem("{\\pos(960,400)}") });

    expect(
      screen.queryByRole("button", { name: "Scale X (\\\\fscx, approximate)" }),
    ).toBeNull();
  });

  it("starts a move from the anchor shown when \\pos and \\move are both set, as Aegisub does", async () => {
    const onCommit = vi.fn();
    setPlayheadMs(2000);
    renderWithVideo({
      item: makeItem("{\\pos(960,400)\\move(100,100,200,200)}Hello"),
      onCommit,
    });

    await userEvent.click(screen.getByRole("radio", { name: "Move" }));
    await userEvent.click(
      screen.getByRole("button", { name: "Start at playhead" }),
    );

    const move = readMove(onCommit.mock.calls[0][0]);
    expect(move?.from).toEqual({ x: 960, y: 400 });
    expect(move?.times).toEqual({ start: 1000, end: 2000 });
  });

  it("drags the end of a move and commits the new end point", async () => {
    const onCommit = vi.fn();
    renderWithVideo({
      item: makeItem("{\\move(100,100,200,200)}Hello"),
      onCommit,
    });

    await userEvent.click(screen.getByRole("radio", { name: "Move" }));
    dragHandle("Move end (\\\\move)", { x: 100, y: 100 }, { x: 110, y: 100 });

    expect(readMove(onCommit.mock.calls[0][0])?.to).toEqual({ x: 220, y: 200 });
  });

  it("removes the move when Clear move is pressed", async () => {
    const onCommit = vi.fn();
    renderWithVideo({
      item: makeItem("{\\move(100,100,200,200)}Hello"),
      onCommit,
    });

    await userEvent.click(screen.getByRole("radio", { name: "Move" }));
    await userEvent.click(screen.getByRole("button", { name: "Clear move" }));

    expect(onCommit.mock.calls[0][0]).not.toContain("\\move");
  });

  it("disables Clear move when the line has no move", async () => {
    renderWithVideo({ item: makeItem("Hello") });

    await userEvent.click(screen.getByRole("radio", { name: "Move" }));

    expect(
      (screen.getByRole("button", { name: "Clear move" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    expect(screen.queryByRole("button", { name: /Move start/ })).toBeNull();
  });

  it("builds a vector clip from the clicked points and applies it", async () => {
    const onCommit = vi.fn();
    renderWithVideo({ item: makeItem("Hello"), onCommit });

    await userEvent.click(screen.getByRole("radio", { name: "Vector clip" }));
    const surface = document.querySelector<HTMLElement>(
      '[role="presentation"]',
    )!;
    const apply = screen.getByRole("button", { name: "Apply clip" });
    expect((apply as HTMLButtonElement).disabled).toBe(true);

    fireEvent.pointerDown(surface, { clientX: 100, clientY: 50 });
    fireEvent.pointerDown(surface, { clientX: 300, clientY: 50 });
    fireEvent.pointerDown(surface, { clientX: 200, clientY: 250 });
    expect(screen.getByRole("button", { name: "Point 3" })).toBeTruthy();
    expect((apply as HTMLButtonElement).disabled).toBe(false);

    await userEvent.click(apply);

    expect(onCommit).toHaveBeenCalledWith(
      "{\\clip(m 200 100 l 600 100 400 500)}Hello",
    );
    expect(screen.queryByRole("button", { name: "Point 1" })).toBeNull();
  });

  it("applies the points as an inverse clip", async () => {
    const onCommit = vi.fn();
    renderWithVideo({ item: makeItem("Hello"), onCommit });

    await userEvent.click(screen.getByRole("radio", { name: "Vector clip" }));
    const surface = document.querySelector<HTMLElement>(
      '[role="presentation"]',
    )!;
    fireEvent.pointerDown(surface, { clientX: 100, clientY: 50 });
    fireEvent.pointerDown(surface, { clientX: 300, clientY: 50 });
    fireEvent.pointerDown(surface, { clientX: 200, clientY: 250 });
    await userEvent.click(
      screen.getByRole("button", { name: "Apply inverse clip" }),
    );

    expect(onCommit.mock.calls[0][0]).toMatch(/^\{\\iclip\(m /);
  });

  it("undoes and clears the points being placed", async () => {
    renderWithVideo({ item: makeItem("Hello") });

    await userEvent.click(screen.getByRole("radio", { name: "Vector clip" }));
    const surface = document.querySelector<HTMLElement>(
      '[role="presentation"]',
    )!;
    fireEvent.pointerDown(surface, { clientX: 100, clientY: 50 });
    fireEvent.pointerDown(surface, { clientX: 300, clientY: 50 });

    await userEvent.click(screen.getByRole("button", { name: "Undo point" }));
    expect(screen.getByRole("button", { name: "Point 1" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Point 2" })).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Clear points" }));
    expect(screen.queryByRole("button", { name: "Point 1" })).toBeNull();
    expect(
      (screen.getByRole("button", { name: "Undo point" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });

  it("moves a placed point when its handle is dragged", async () => {
    renderWithVideo({ item: makeItem("Hello") });

    await userEvent.click(screen.getByRole("radio", { name: "Vector clip" }));
    const surface = document.querySelector<HTMLElement>(
      '[role="presentation"]',
    )!;
    fireEvent.pointerDown(surface, { clientX: 100, clientY: 50 });
    fireEvent.pointerDown(surface, { clientX: 300, clientY: 50 });
    const polygon = () =>
      document.querySelector("polygon")?.getAttribute("points");
    const before = polygon();

    dragHandle("Point 1", { x: 100, y: 50 }, { x: 110, y: 50 });

    expect(polygon()).not.toBe(before);
    expect(polygon()?.split(" ")[0]).toBe("110,50");
  });

  it("clears an existing clip from the line", async () => {
    const onCommit = vi.fn();
    renderWithVideo({
      item: makeItem("{\\clip(0,0,100,100)}Hello"),
      onCommit,
    });

    await userEvent.click(screen.getByRole("radio", { name: "Vector clip" }));
    await userEvent.click(screen.getByRole("button", { name: "Clear clip" }));

    expect(onCommit).toHaveBeenCalledWith("Hello");
  });

  it("builds a drawing from the points, relative to the anchor", async () => {
    const onCommit = vi.fn();
    renderWithVideo({ item: makeItem("Hello"), onCommit });

    await userEvent.click(screen.getByRole("radio", { name: "Drawing" }));
    const surface = document.querySelector<HTMLElement>(
      '[role="presentation"]',
    )!;
    fireEvent.pointerDown(surface, { clientX: 100, clientY: 50 });
    fireEvent.pointerDown(surface, { clientX: 300, clientY: 50 });
    fireEvent.pointerDown(surface, { clientX: 200, clientY: 250 });
    await userEvent.click(
      screen.getByRole("button", { name: "Apply drawing" }),
    );

    const committed = onCommit.mock.calls[0][0] as string;
    expect(committed).toContain("\\an7");
    expect(committed).toContain("\\pos(960,1070)");
    expect(committed).toContain("m -760 -970 l -360 -970 -560 -570");
  });

  it("keeps an existing move, scale and rotation when applying a drawing", async () => {
    const onCommit = vi.fn();
    renderWithVideo({
      item: makeItem("{\\move(10,20,110,120)\\fscx50\\frz30}Hello"),
      onCommit,
    });

    await userEvent.click(screen.getByRole("radio", { name: "Drawing" }));
    const surface = document.querySelector<HTMLElement>(
      '[role="presentation"]',
    )!;
    fireEvent.pointerDown(surface, { clientX: 100, clientY: 50 });
    fireEvent.pointerDown(surface, { clientX: 300, clientY: 50 });
    fireEvent.pointerDown(surface, { clientX: 200, clientY: 250 });
    await userEvent.click(
      screen.getByRole("button", { name: "Apply drawing" }),
    );

    const committed = onCommit.mock.calls[0][0] as string;
    expect(committed).toContain("\\an7");
    expect(committed).toContain("\\move(10,20,110,120)");
    expect(committed).not.toContain("\\pos(");
    expect(committed).toContain("\\fscx50");
    expect(committed).toContain("\\frz30");
  });

  it("undoes \\fscx when building a drawing, so it renders where it was drawn", async () => {
    const onCommit = vi.fn();
    renderWithVideo({ item: makeItem("{\\fscx50}Hello"), onCommit });

    await userEvent.click(screen.getByRole("radio", { name: "Drawing" }));
    const surface = document.querySelector<HTMLElement>(
      '[role="presentation"]',
    )!;
    fireEvent.pointerDown(surface, { clientX: 100, clientY: 50 });
    fireEvent.pointerDown(surface, { clientX: 300, clientY: 50 });
    fireEvent.pointerDown(surface, { clientX: 200, clientY: 250 });
    await userEvent.click(
      screen.getByRole("button", { name: "Apply drawing" }),
    );

    const committed = onCommit.mock.calls[0][0] as string;
    expect(committed).toContain("\\fscx50");
    expect(committed).toContain("m -1520 -970 l -720 -970 -1120 -570");
  });

  it("uses \\pos as the anchor and drops the \\move, as Aegisub does", async () => {
    const onCommit = vi.fn();
    renderWithVideo({
      item: makeItem("{\\pos(200,100)\\move(10,20,110,120)}Hello"),
      onCommit,
    });

    await userEvent.click(screen.getByRole("radio", { name: "Drawing" }));
    const surface = document.querySelector<HTMLElement>(
      '[role="presentation"]',
    )!;
    fireEvent.pointerDown(surface, { clientX: 100, clientY: 50 });
    fireEvent.pointerDown(surface, { clientX: 300, clientY: 50 });
    fireEvent.pointerDown(surface, { clientX: 200, clientY: 250 });
    await userEvent.click(
      screen.getByRole("button", { name: "Apply drawing" }),
    );

    const committed = onCommit.mock.calls[0][0] as string;
    expect(committed).toContain("\\pos(200,100)");
    expect(committed).not.toContain("\\move(");
  });

  it("removes an existing drawing from the line", async () => {
    const onCommit = vi.fn();
    renderWithVideo({
      item: makeItem("{\\an7\\pos(0,0)}{\\p1}m 0 0 l 100 0 100 100{\\p0}"),
      onCommit,
    });

    await userEvent.click(screen.getByRole("radio", { name: "Drawing" }));
    await userEvent.click(
      screen.getByRole("button", { name: "Clear drawing" }),
    );

    expect(onCommit).toHaveBeenCalledWith(
      expect.not.stringContaining("{\\p1}"),
    );
  });

  it("keeps Apply drawing disabled until three points are placed", async () => {
    renderWithVideo({ item: makeItem("Hello") });

    await userEvent.click(screen.getByRole("radio", { name: "Drawing" }));
    const surface = document.querySelector<HTMLElement>(
      '[role="presentation"]',
    )!;
    fireEvent.pointerDown(surface, { clientX: 100, clientY: 50 });
    fireEvent.pointerDown(surface, { clientX: 300, clientY: 50 });

    expect(
      (
        screen.getByRole("button", {
          name: "Apply drawing",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    expect(
      (
        screen.getByRole("button", {
          name: "Clear drawing",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
  });

  it("writes the typesetting tags it reads back, so the handles match the line", () => {
    const text = writeTypesettingTags("Hello", { pos: { x: 10, y: 20 } });
    renderWithVideo({ item: makeItem(text) });

    expect(handle("Position (\\\\pos)").style.left).toBe("5px");
  });
});
