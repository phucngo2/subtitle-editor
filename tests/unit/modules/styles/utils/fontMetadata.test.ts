import { describe, expect, it } from "vitest";
import {
  fontNamesMatch,
  readFontNames,
} from "@/modules/styles/utils/fontMetadata";
import { fontFixture } from "./fontFixture";

describe("font metadata", () => {
  it("reads internal family names and normalizes vertical font names", () => {
    expect(readFontNames(fontFixture("Noto Sans"))).toEqual(["Noto Sans"]);
    expect(fontNamesMatch(["Noto Sans"], " @noto sans ")).toBe(true);
    expect(fontNamesMatch(["Noto Sans"], "Arial")).toBe(false);
  });

  it("reads the faces of a TrueType collection", () => {
    const face = fontFixture("Arial");
    const bytes = new Uint8Array(16 + face.length);
    const view = new DataView(bytes.buffer);
    view.setUint32(0, 0x74746366);
    view.setUint32(4, 0x00010000);
    view.setUint32(8, 1);
    view.setUint32(12, 16);
    bytes.set(face, 16);
    view.setUint32(36, 44);
    expect(readFontNames(bytes)).toEqual(["Arial"]);
  });

  it("rejects non-font files and invalid offsets", () => {
    expect(() => readFontNames(Uint8Array.of(1))).toThrow("truncated");
    expect(() => readFontNames(new Uint8Array(12))).toThrow("valid TrueType");
    const bytes = fontFixture();
    new DataView(bytes.buffer).setUint32(20, 1000000);
    expect(() => readFontNames(bytes)).toThrow("offsets");
  });

  it("accepts OpenType typographic family names and Unicode platform records", () => {
    const bytes = fontFixture("Noto Serif");
    const view = new DataView(bytes.buffer);
    view.setUint32(0, 0x4f54544f);
    view.setUint16(34, 0);
    view.setUint16(40, 16);
    expect(readFontNames(bytes)).toEqual(["Noto Serif"]);
  });

  it("rejects name strings outside the name table", () => {
    const bytes = fontFixture();
    new DataView(bytes.buffer).setUint16(44, 1000);
    expect(() => readFontNames(bytes)).toThrow("name string");
  });

  it("does not substitute a filename when family metadata is absent", () => {
    const bytes = fontFixture();
    new DataView(bytes.buffer).setUint16(40, 2);
    expect(() => readFontNames(bytes)).toThrow("No supported font family");
  });
});
