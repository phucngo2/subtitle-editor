import { describe, expect, it } from "vitest";
import {
  createEmptyScript,
  parseAss,
  parseAssTime,
} from "@/modules/ass/utils/ass";
import { loadProject, saveProject } from "@/modules/ass/utils/projectStorage";
import { subtitlesFromClipboard } from "@/modules/subtitles/utils/subtitles";

const EVENTS_HEADER = [
  "[Events]",
  "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
];

const memoryStorage = () => {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
};

describe("parseAss with empty or garbage input", () => {
  it("returns an empty script with the default styles for an empty string", () => {
    const script = parseAss("");
    expect(script.events).toEqual([]);
    expect(script.styles.length).toBeGreaterThan(0);
    expect(script.info).toEqual({});
  });

  it("ignores text that is not ASS and returns no events", () => {
    const script = parseAss("\u0000\u0001 not an ass file\n@@@ {{{ ]]]\n");
    expect(script.events).toEqual([]);
    expect(script.styles.length).toBeGreaterThan(0);
  });

  it("returns no events from clipboard text without Dialogue lines", () => {
    expect(subtitlesFromClipboard("hello world").events).toEqual([]);
  });

  it("fails with a controlled error when the file is cut off inside a Dialogue timestamp", () => {
    const truncated = [...EVENTS_HEADER, "Dialogue: 0,0:00:01.00,0:00:"].join(
      "\n",
    );
    expect(() => parseAss(truncated)).toThrow(/Invalid ASS time/);
  });

  it("uses the zero-time fallback for a Dialogue line that stops after Start", () => {
    const text = [...EVENTS_HEADER, "Dialogue: 0,0:00:01.00"].join("\n");
    const [event] = parseAss(text).events;
    expect(event.start).toBe(1000);
    expect(event.end).toBe(0);
    expect(event.text).toBe("");
  });

  it("uses the default event columns when the Format line is missing", () => {
    const text = [
      "[Events]",
      "Dialogue: 0,0:00:01.00,0:00:02.00,Alt,,0,0,0,,Hi, there",
    ].join("\n");
    const [event] = parseAss(text).events;
    expect(event.start).toBe(1000);
    expect(event.end).toBe(2000);
    expect(event.style).toBe("Alt");
    expect(event.text).toBe("Hi, there");
  });

  it("rejects invalid timestamps with a descriptive error", () => {
    const badStart = [
      ...EVENTS_HEADER,
      "Dialogue: 0,abc,0:00:02.00,Default,,0,0,0,,x",
    ];
    const emptyEnd = [
      ...EVENTS_HEADER,
      "Dialogue: 0,0:00:01.00,,Default,,0,0,0,,x",
    ];
    const longFraction = [
      ...EVENTS_HEADER,
      "Dialogue: 0,0:00:01.2345,0:00:02.00,Default,,0,0,0,,x",
    ];
    for (const lines of [badStart, emptyEnd, longFraction]) {
      expect(() => parseAss(lines.join("\n"))).toThrow(/Invalid ASS time/);
    }
  });

  it("rejects malformed time strings", () => {
    expect(() => parseAssTime("")).toThrow(/Invalid ASS time/);
    expect(() => parseAssTime("1:2")).toThrow(/Invalid ASS time/);
    expect(() => parseAssTime("00:00:01:00")).toThrow(/Invalid ASS time/);
  });
});

describe("corrupt project storage", () => {
  it("loads null when the stored project cannot be parsed", () => {
    const storage = memoryStorage();
    storage.setItem(
      "subtitle-editor.project",
      [...EVENTS_HEADER, "Dialogue: 0,bad,0:00:02.00,Default,,0,0,0,,x"].join(
        "\n",
      ),
    );
    expect(loadProject(storage)).toBeNull();
  });

  it("loads a project that was saved by the app", () => {
    const storage = memoryStorage();
    expect(saveProject(createEmptyScript(), storage)).toBe(true);
    expect(loadProject(storage)?.events).toEqual([]);
  });
});
