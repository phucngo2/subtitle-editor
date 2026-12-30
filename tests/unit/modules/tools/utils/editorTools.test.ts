import { describe, expect, it } from "vitest";
import { createEmptyScript, createSubtitleItem } from "@/modules/ass/utils/ass";
import { createSilentWav } from "@/modules/media/utils/media";
import {
  patchEvents,
  replaceVisibleText,
} from "@/modules/subtitles/utils/subtitles";
import {
  parseTimeInput,
  previewRange,
} from "@/modules/timeline/utils/timeline";
import {
  collectScriptFonts,
  createFontDetector,
} from "@/modules/styles/utils/fonts";

describe("previewRange", () => {
  const line = { start: 1000, end: 1300 };

  it("plays 500 ms around the edges, clamped to the line and to 0", () => {
    expect(previewRange(line, "before")).toEqual({ start: 500, end: 1000 });
    expect(previewRange({ start: 200, end: 900 }, "before")).toEqual({
      start: 0,
      end: 200,
    });
    expect(previewRange(line, "after")).toEqual({ start: 1300, end: 1800 });
    expect(previewRange(line, "first")).toEqual({ start: 1000, end: 1300 });
    expect(previewRange(line, "last")).toEqual({ start: 1000, end: 1300 });
    expect(previewRange({ start: 0, end: 2000 }, "last")).toEqual({
      start: 1500,
      end: 2000,
    });
  });
});

describe("parseTimeInput", () => {
  it("reads seconds, minutes and hours with optional fractions", () => {
    expect(parseTimeInput("90")).toBe(90_000);
    expect(parseTimeInput("1:30.5")).toBe(90_500);
    expect(parseTimeInput(" 0:01:23.45 ")).toBe(83_450);
    expect(parseTimeInput("1:00:00,250")).toBe(3_600_250);
  });

  it("rejects text that is not a time", () => {
    expect(parseTimeInput("")).toBeNull();
    expect(parseTimeInput("1:2:3:4")).toBeNull();
    expect(parseTimeInput("abc")).toBeNull();
  });
});

describe("translation helpers", () => {
  it("keeps leading override blocks and converts newlines", () => {
    expect(
      replaceVisibleText(
        "{\\an8}{\\pos(10,20)}Hello {\\i1}there",
        " Xin\nchào ",
      ),
    ).toBe("{\\an8}{\\pos(10,20)}Xin\\Nchào");
    expect(replaceVisibleText("Plain", "Thay")).toBe("Thay");
  });

  it("patches only the given lines", () => {
    const events = [
      createSubtitleItem({ id: "a", start: 0, end: 1 }),
      createSubtitleItem({ id: "b", start: 0, end: 1 }),
    ];
    const result = patchEvents(events, new Set(["b"]), {
      name: "Bob",
      layer: 2,
    });
    expect(result[0]).toBe(events[0]);
    expect(result[1]).toMatchObject({ id: "b", name: "Bob", layer: 2 });
  });
});

describe("createSilentWav", () => {
  it("writes an 8 kHz 8-bit mono PCM header with silent samples", async () => {
    const bytes = new Uint8Array(await createSilentWav(500).arrayBuffer());
    const view = new DataView(bytes.buffer);
    const text = (offset: number) =>
      String.fromCharCode(...bytes.slice(offset, offset + 4));

    expect(text(0)).toBe("RIFF");
    expect(text(8)).toBe("WAVE");
    expect(view.getUint32(24, true)).toBe(8000);
    expect(view.getUint16(34, true)).toBe(8);
    expect(view.getUint32(40, true)).toBe(4000);
    expect(bytes.length).toBe(44 + 4000);
    expect(bytes[44]).toBe(128);
  });
});

describe("script fonts", () => {
  it("collects style and inline fonts, ignoring case and the vertical @ prefix", () => {
    const script = createEmptyScript();
    script.styles = [
      { ...script.styles[0], Name: "Main", Fontname: "Arial" },
      { ...script.styles[0], Name: "Sign", Fontname: "@Gandhi Sans" },
    ];
    script.events = [
      createSubtitleItem({ id: "a", start: 0, end: 1, style: "Main" }),
      createSubtitleItem({
        id: "b",
        start: 0,
        end: 1,
        style: "Main",
        text: "{\\fnarial}x{\\fnImpact}y",
      }),
      createSubtitleItem({ id: "c", start: 0, end: 1, style: "Sign" }),
    ];

    expect(collectScriptFonts(script)).toEqual([
      { name: "Arial", styles: ["Main"], lineIds: ["a", "b"] },
      { name: "Gandhi Sans", styles: ["Sign"], lineIds: ["c"] },
      { name: "Impact", styles: [], lineIds: ["b"] },
    ]);
  });

  it("detects installed fonts by a change in measured width", () => {
    const context = { font: "", measureText: () => ({ width: 0 }) };
    context.measureText = () => ({
      width: context.font.includes('"Installed"') ? 120 : 100,
    });
    const isInstalled = createFontDetector(
      context as unknown as CanvasRenderingContext2D,
    );

    expect(isInstalled("Installed")).toBe(true);
    expect(isInstalled("Missing")).toBe(false);
    expect(createFontDetector(null)("Anything")).toBeNull();
  });
});
