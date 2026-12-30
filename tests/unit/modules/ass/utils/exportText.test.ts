import { describe, expect, it } from "vitest";
import {
  formatExport,
  selectExportItems,
  toPlainLines,
} from "@/modules/ass/utils/exportText";
import type { SubtitleItem } from "@/modules/ass/utils/types";

const item = (overrides: Partial<SubtitleItem>): SubtitleItem => ({
  id: "a",
  layer: 0,
  start: 0,
  end: 1000,
  style: "Default",
  name: "",
  marginL: 0,
  marginR: 0,
  marginV: 0,
  effect: "",
  text: "Hello",
  comment: false,
  ...overrides,
});

const options = {
  format: "txt" as const,
  withTimestamps: false,
  timeFormat: "ass" as const,
};

describe("toPlainLines", () => {
  it("removes override tags and splits on line breaks", () => {
    expect(toPlainLines("{\\an8}Hi\\Nthere\\hyou")).toEqual([
      "Hi",
      "there you",
    ]);
  });
});

describe("selectExportItems", () => {
  const events = [
    item({ id: "b", start: 2000, style: "Top" }),
    item({ id: "a", start: 1000, style: "Default" }),
    item({ id: "c", start: 3000, style: "Top", comment: true }),
  ];

  it("returns all non-comment lines in start order", () => {
    expect(selectExportItems(events, { kind: "all" }).map((e) => e.id)).toEqual(
      ["a", "b"],
    );
  });

  it("keeps only the selected ids", () => {
    const picked = selectExportItems(events, {
      kind: "selected",
      ids: ["b", "c"],
    });
    expect(picked.map((e) => e.id)).toEqual(["b"]);
  });

  it("keeps lines whose style is in the list", () => {
    const picked = selectExportItems(events, {
      kind: "styles",
      names: ["Top"],
    });
    expect(picked.map((e) => e.id)).toEqual(["b"]);
  });
});

describe("formatExport", () => {
  const items = [item({ start: 61500, end: 65000, text: "{\\b1}Hi\\Nthere" })];

  it("writes plain lines without timestamps", () => {
    expect(formatExport(items, options)).toBe("Hi there\n");
  });

  it("adds ASS timestamps when requested", () => {
    expect(formatExport(items, { ...options, withTimestamps: true })).toBe(
      "[0:01:01.50 - 0:01:05.00] Hi there\n",
    );
  });

  it("adds SRT timestamps when requested", () => {
    expect(
      formatExport(items, {
        ...options,
        withTimestamps: true,
        timeFormat: "srt",
      }),
    ).toBe("[00:01:01,500 - 00:01:05,000] Hi there\n");
  });

  it("writes each subtitle as a markdown list item", () => {
    expect(formatExport(items, { ...options, format: "md" })).toBe(
      "- Hi there\n",
    );
  });

  it("writes numbered SRT cues with comma milliseconds and basic formatting", () => {
    const srt = formatExport(items, { ...options, format: "srt" });
    expect(srt).toBe("1\n00:01:01,500 --> 00:01:05,000\n<b>Hi\nthere</b>\n");
  });

  it("writes a WebVTT header and dot milliseconds", () => {
    const vtt = formatExport(items, { ...options, format: "vtt" });
    expect(vtt).toBe(
      "WEBVTT\n\n00:01:01.500 --> 00:01:05.000\n<b>Hi\nthere</b>\n",
    );
  });
});
