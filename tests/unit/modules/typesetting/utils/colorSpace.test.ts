import { describe, expect, it } from "vitest";
import {
  assColorToRgb,
  hexToRgb,
  hslToRgb,
  hsvToRgb,
  pointerToVideoPixel,
  rgbToAssColor,
  rgbToHsl,
  rgbToHsv,
} from "@/modules/typesetting/utils/colorSpace";

describe("color space conversions", () => {
  it("converts pure red to known HSL and HSV values", () => {
    expect(rgbToHsl({ r: 255, g: 0, b: 0 })).toEqual({ h: 0, s: 100, l: 50 });
    expect(rgbToHsv({ r: 255, g: 0, b: 0 })).toEqual({ h: 0, s: 100, v: 100 });
  });

  it("round-trips RGB through HSL and HSV", () => {
    const samples = [
      { r: 12, g: 200, b: 99 },
      { r: 240, g: 240, b: 16 },
      { r: 0, g: 0, b: 0 },
      { r: 128, g: 128, b: 128 },
    ];
    for (const rgb of samples) {
      expect(hslToRgb(rgbToHsl(rgb))).toEqual(rgb);
      expect(hsvToRgb(rgbToHsv(rgb))).toEqual(rgb);
    }
  });

  it("writes ASS colors in BGR order and reads them back", () => {
    expect(rgbToAssColor({ r: 255, g: 0, b: 0 })).toBe("&H000000FF&");
    expect(assColorToRgb("&H0080FF10&")).toEqual({ r: 0x10, g: 0xff, b: 0x80 });
  });

  it("rejects malformed hex and ASS input", () => {
    expect(hexToRgb("#12345")).toBeNull();
    expect(assColorToRgb("&HZZ&")).toBeNull();
  });
});

describe("pointerToVideoPixel", () => {
  const picture = { left: 100, top: 0, width: 200, height: 100 };
  const rect = { left: 0, top: 0 };

  it("maps the picture's corners to the video's pixel grid", () => {
    expect(pointerToVideoPixel(100, 0, rect, picture, 1920, 1080)).toEqual({
      x: 0,
      y: 0,
    });
    expect(pointerToVideoPixel(299.5, 99.5, rect, picture, 1920, 1080)).toEqual(
      { x: 1915, y: 1074 },
    );
  });

  it("returns null in the letterbox outside the picture", () => {
    expect(pointerToVideoPixel(50, 50, rect, picture, 1920, 1080)).toBeNull();
  });
});
