import { describe, expect, it } from "vitest";
import {
  circlePath,
  drawingBlock,
  drawingText,
  removeDrawing,
  moveAtTime,
  moveTag,
  normalizePoints,
  toDrawingSpace,
  polygonPath,
  readMove,
  rectClipTag,
  rectanglePath,
  replaceTag,
  vectorClipTag,
  writeMove,
} from "@/modules/typesetting/utils/shapes";

describe("drawing paths", () => {
  it("builds a rectangle and a polygon from points", () => {
    expect(rectanglePath(100, 50)).toBe("m 0 0 l 100 0 100 50 0 50");
    expect(
      polygonPath([
        { x: 1, y: 2 },
        { x: 3, y: 4 },
        { x: 5, y: 6 },
      ]),
    ).toBe("m 1 2 l 3 4 5 6");
    expect(polygonPath([])).toBe("");
  });

  it("builds a circle from four curves that start and end on the axes", () => {
    const path = circlePath(10);
    expect(path.startsWith("m 0 -10 b")).toBe(true);
    expect(path.match(/\bb\b/g)).toHaveLength(4);
    expect(path.endsWith("0 -10")).toBe(true);
  });

  it("wraps a drawing in a \\p block at the requested level", () => {
    expect(drawingBlock("m 0 0 l 1 1")).toBe("{\\p1}m 0 0 l 1 1{\\p0}");
    expect(drawingBlock("m 0 0", 4)).toBe("{\\p4}m 0 0{\\p0}");
  });
});

describe("clip tags", () => {
  it("writes rectangle clips and their inverse", () => {
    const rect = { x1: 0, y1: 10, x2: 100, y2: 60 };
    expect(rectClipTag(rect)).toBe("\\clip(0,10,100,60)");
    expect(rectClipTag(rect, true)).toBe("\\iclip(0,10,100,60)");
  });

  it("wraps a vector path in a clip", () => {
    expect(vectorClipTag(rectanglePath(4, 4), true)).toBe(
      "\\iclip(m 0 0 l 4 0 4 4 0 4)",
    );
  });
});

describe("move tags", () => {
  it("writes a move with and without timing", () => {
    expect(moveTag({ x: 10, y: 20 }, { x: 30, y: 40 })).toBe(
      "\\move(10,20,30,40)",
    );
    expect(
      moveTag({ x: 10, y: 20 }, { x: 30, y: 40 }, { start: 0, end: 500 }),
    ).toBe("\\move(10,20,30,40,0,500)");
  });

  it("reads a move back, with its timing when present", () => {
    expect(readMove("{\\move(10,20,30,40,0,500)}Hi")).toEqual({
      from: { x: 10, y: 20 },
      to: { x: 30, y: 40 },
      times: { start: 0, end: 500 },
    });
    expect(readMove("{\\move(1,2,3,4)}Hi")?.times).toBeNull();
    expect(readMove("{\\pos(1,2)}Hi")).toBeNull();
  });
});

describe("replaceTag", () => {
  it("replaces an existing clip in every block and adds the new tag first", () => {
    expect(
      replaceTag(
        "{\\clip(1,2,3,4)\\fs20}a{\\clip(0,0,5,5)}b",
        /^\\i?clip\(/,
        "\\iclip(0,0,9,9)",
      ),
    ).toBe("{\\iclip(0,0,9,9)\\fs20}ab");
  });

  it("adds a block when the text has no override tags", () => {
    expect(replaceTag("Hi", /^\\move\(/, "\\move(1,2,3,4)")).toBe(
      "{\\move(1,2,3,4)}Hi",
    );
  });
});

describe("moveAtTime", () => {
  it("creates a move from the start point, with the end at the line end", () => {
    expect(
      readMove(moveAtTime("Hi", { x: 10, y: 20 }, "start", 500, 2000)),
    ).toEqual({
      from: { x: 10, y: 20 },
      to: { x: 10, y: 20 },
      times: { start: 500, end: 2000 },
    });
  });

  it("keeps the start point when the end is set, and clamps the time to the line", () => {
    const first = moveAtTime("Hi", { x: 10, y: 20 }, "start", 100, 2000);
    expect(
      readMove(moveAtTime(first, { x: 30, y: 40 }, "end", 9000, 2000)),
    ).toEqual({
      from: { x: 10, y: 20 },
      to: { x: 30, y: 40 },
      times: { start: 100, end: 2000 },
    });
  });
});

describe("writeMove", () => {
  it("removes every move when given null", () => {
    expect(writeMove("{\\move(1,2,3,4)}Hi", null)).toBe("Hi");
  });
});

describe("normalizePoints", () => {
  it("moves the bounding box to the origin", () => {
    expect(
      normalizePoints([
        { x: 15, y: 30 },
        { x: 25, y: 20 },
      ]),
    ).toEqual([
      { x: 0, y: 10 },
      { x: 10, y: 0 },
    ]);
  });
});

describe("drawingText", () => {
  it("replaces the visible text with a drawing and keeps other override tags", () => {
    expect(drawingText("{\\pos(1,2)\\p1}old{\\p0}", "m 0 0 l 5 0 5 5")).toBe(
      "{\\pos(1,2)}{\\p1}m 0 0 l 5 0 5 5{\\p0}",
    );
  });

  it("places the drawing with the given tags in place of any existing position", () => {
    expect(
      drawingText("{\\an2\\pos(1,2)\\bord2}old", "m 0 0 l 5 0 5 5", [
        "\\an7",
        "\\pos(30,40)",
      ]),
    ).toBe("{\\an7\\pos(30,40)\\bord2}{\\p1}m 0 0 l 5 0 5 5{\\p0}");
  });

  it("drops moves, scale and rotation from the line when a placement is given", () => {
    expect(
      drawingText(
        "{\\move(1,2,3,4)\\fscx50\\fscy200\\frz30\\fr-5\\bord2}old",
        "m 0 0 l 5 0 5 5",
        ["\\an7", "\\pos(30,40)"],
      ),
    ).toBe(
      "{\\an7\\pos(30,40)\\fscx50\\fscy200\\frz30\\fr-5\\bord2}{\\p1}m 0 0 l 5 0 5 5{\\p0}",
    );
  });

  it("keeps scale and rotation tags when no placement is given", () => {
    expect(drawingText("{\\fscx50\\frz30}old", "m 0 0")).toBe(
      "{\\fscx50\\frz30}{\\p1}m 0 0{\\p0}",
    );
  });
});

describe("toDrawingSpace", () => {
  const none = { scaleX: 100, scaleY: 100, rotation: 0 };

  it("maps points relative to the position when there is no transform", () => {
    expect(
      toDrawingSpace(
        [{ x: 110, y: 70 }],
        { x: 100, y: 50 },
        { x: 100, y: 50 },
        none,
      ),
    ).toEqual([{ x: 10, y: 20 }]);
  });

  it("divides by the scale so the drawn points render at their canvas position", () => {
    expect(
      toDrawingSpace(
        [{ x: 120, y: 50 }],
        { x: 100, y: 50 },
        { x: 100, y: 50 },
        {
          ...none,
          scaleX: 50,
        },
      ),
    ).toEqual([{ x: 40, y: 0 }]);
  });

  it("undoes a counter-clockwise rotation about the pivot", () => {
    const [p] = toDrawingSpace(
      [{ x: 100, y: 40 }],
      { x: 100, y: 50 },
      { x: 100, y: 50 },
      { ...none, rotation: 90 },
    );
    expect(p.x).toBeCloseTo(10);
    expect(p.y).toBeCloseTo(0);
  });

  it("pivots the transform on \\org rather than the position", () => {
    const [p] = toDrawingSpace(
      [{ x: 60, y: 0 }],
      { x: 0, y: 0 },
      { x: 50, y: 0 },
      { ...none, scaleX: 200 },
    );
    expect(p).toEqual({ x: 55, y: 0 });
  });
});

describe("removeDrawing", () => {
  it("removes the drawing block and keeps the other override tags", () => {
    expect(removeDrawing("{\\an5}{\\p1}m 0 0 l 5 0{\\p0}")).toBe("{\\an5}");
    expect(removeDrawing("{\\p1}m 0 0{\\p0}Hello")).toBe("Hello");
  });

  it("leaves text without a drawing unchanged", () => {
    expect(removeDrawing("{\\an5}Hello")).toBe("{\\an5}Hello");
  });
});
