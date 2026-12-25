import { describe, expect, it } from "vitest";
import {
  createEmptyScript,
  formatAssTime,
  formatAssTimeMs,
  parseAss,
  parseAssTime,
  serializeAss,
} from "../../utils/ass/ass";

describe("ASS time conversion", () => {
  it("round-trips centisecond timestamps", () => {
    expect(parseAssTime("1:02:03.45")).toBe(3723450);
    expect(formatAssTime(3723450)).toBe("1:02:03.45");
  });

  it("rounds milliseconds to the nearest centisecond when formatting", () => {
    expect(formatAssTime(1234)).toBe("0:00:01.23");
    expect(formatAssTime(1236)).toBe("0:00:01.24");
  });

  it("keeps millisecond precision for display and editing", () => {
    expect(formatAssTimeMs(1234)).toBe("0:00:01.234");
    expect(formatAssTimeMs(3723450)).toBe("1:02:03.450");
    expect(parseAssTime("0:00:01.234")).toBe(1234);
    expect(parseAssTime("0:00:01.5")).toBe(1500);
  });
});

describe("parseAss", () => {
  it("keeps commas in the Text field and handles CRLF and BOM", () => {
    const content = [
      "\uFEFF[Script Info]",
      "Title: Demo",
      "",
      "[Events]",
      "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
      "Dialogue: 0,0:00:01.00,0:00:02.50,Default,,0,0,0,,Hello, world",
      "",
    ].join("\r\n");

    const script = parseAss(content);

    expect(script.info.Title).toBe("Demo");
    expect(script.events).toHaveLength(1);
    expect(script.events[0]).toMatchObject({
      start: 1000,
      end: 2500,
      style: "Default",
      text: "Hello, world",
    });
  });

  it("uses the file's own style columns when they differ from the defaults", () => {
    const content = [
      "[V4+ Styles]",
      "Format: Name, Fontname, Fontsize, Outline",
      "Style: Main,Noto Sans,36,3",
    ].join("\n");

    const script = parseAss(content);

    expect(script.styleFormat).toEqual([
      "Name",
      "Fontname",
      "Fontsize",
      "Outline",
    ]);
    expect(script.styles[0]).toEqual({
      Name: "Main",
      Fontname: "Noto Sans",
      Fontsize: "36",
      Outline: "3",
    });
  });

  it("round-trips through serializeAss without changing the parsed data", () => {
    const script = createEmptyScript();
    script.events = [
      {
        id: "a",
        layer: 0,
        start: 500,
        end: 2000,
        style: "Default",
        name: "",
        marginL: 0,
        marginR: 0,
        marginV: 0,
        effect: "",
        text: "Line one\\NLine two",
        comment: false,
      },
    ];

    const reparsed = parseAss(serializeAss(script));

    expect(reparsed.events.map(({ id, ...rest }) => rest)).toEqual(
      script.events.map(({ id, ...rest }) => rest),
    );
    expect(reparsed.styles).toEqual(script.styles);
  });

  it("writes real newlines in event text as \\N", () => {
    const script = createEmptyScript();
    script.events = [
      {
        id: "b",
        layer: 0,
        start: 0,
        end: 1000,
        style: "Default",
        name: "",
        marginL: 0,
        marginR: 0,
        marginV: 0,
        effect: "",
        text: "first\nsecond",
        comment: false,
      },
    ];

    expect(serializeAss(script)).toContain(
      "Dialogue: 0,0:00:00.00,0:00:01.00,Default,,0,0,0,,first\\Nsecond",
    );
  });

  it("keeps Comment lines as comments through a round-trip", () => {
    const text = [
      "[Events]",
      "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
      "Comment: 0,0:00:00.00,0:00:01.00,Default,,0,0,0,,note",
      "Dialogue: 0,0:00:01.00,0:00:02.00,Default,,0,0,0,,line",
    ].join("\n");
    const script = parseAss(text);
    expect(script.events.map((e) => e.comment)).toEqual([true, false]);
    const out = serializeAss(script);
    expect(out).toContain(
      "Comment: 0,0:00:00.00,0:00:01.00,Default,,0,0,0,,note",
    );
    expect(out).toContain(
      "Dialogue: 0,0:00:01.00,0:00:02.00,Default,,0,0,0,,line",
    );
  });
});
