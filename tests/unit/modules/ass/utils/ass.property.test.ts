import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_STYLE_FORMAT,
  formatAssTime,
  formatAssTimeMs,
  parseAss,
  parseAssTime,
  serializeAss,
} from "@/modules/ass/utils/ass";
import {
  encodeAssText,
  exportFileName,
} from "@/modules/ass/utils/exportOptions";
import type { AssScript, SubtitleItem } from "@/modules/ass/utils/types";

const MAX_MS = 100 * 3_600_000;

const timeMs = fc.integer({ min: 0, max: MAX_MS });
const csAlignedMs = fc.integer({ min: 0, max: MAX_MS / 10 }).map((n) => n * 10);

const token = fc.stringMatching(/^[A-Za-z0-9&#]{1,12}$/);
const word = fc.stringMatching(/^[A-Za-z0-9]{0,8}$/);

// Pieces that stress the Text field: commas, override braces, backslashes,
// line breaks, and non-ASCII text.
const textPiece = fc.constantFrom(
  ",",
  "{",
  "}",
  "\\",
  "\\N",
  "\\n",
  "\n",
  "\r\n",
  "{\\i1}",
  "é",
  "日本語",
  "😀",
  "\u2028",
  "\t",
  " ",
);
// A trailing lone "\r" is dropped by the line splitter on reparse (it reads as a CRLF), so it cannot round-trip.
const eventText = fc
  .array(fc.oneof(textPiece, fc.string({ unit: "grapheme", maxLength: 6 })), {
    maxLength: 12,
  })
  .map((parts) => parts.join(""))
  .filter((text) => !text.endsWith("\r"));

const makeEventArb = (times: fc.Arbitrary<number>) =>
  fc.record({
    layer: fc.integer({ min: 0, max: 99 }),
    start: times,
    end: times,
    style: token,
    name: word,
    marginL: fc.integer({ min: 0, max: 9999 }),
    marginR: fc.integer({ min: 0, max: 9999 }),
    marginV: fc.integer({ min: 0, max: 9999 }),
    effect: word,
    text: eventText,
    comment: fc.boolean(),
  });

const styleArb = fc
  .array(token, {
    minLength: DEFAULT_STYLE_FORMAT.length,
    maxLength: DEFAULT_STYLE_FORMAT.length,
  })
  .map((values) =>
    Object.fromEntries(
      DEFAULT_STYLE_FORMAT.map((name, i) => [name, values[i]]),
    ),
  );

const scriptArb = fc
  .record({
    info: fc.dictionary(
      fc.stringMatching(/^[A-Za-z][A-Za-z0-9]{0,11}$/),
      fc
        .stringMatching(/^[A-Za-z0-9][A-Za-z0-9. ]{0,15}$/)
        .map((value) => value.trimEnd()),
    ),
    infoComments: fc.array(
      fc
        .stringMatching(/^[A-Za-z0-9 ]{0,20}$/)
        .map((value) => `;${value}`.trimEnd()),
      { maxLength: 3 },
    ),
    styles: fc.array(styleArb, { minLength: 1, maxLength: 4 }),
    events: fc.array(makeEventArb(timeMs), { maxLength: 8 }),
  })
  .map(({ info, infoComments, styles, events }): AssScript => ({
    info,
    infoComments,
    styleFormat: DEFAULT_STYLE_FORMAT,
    styles,
    events: events.map((event) => ({ id: "generated", ...event })),
  }));

const withoutIds = (events: SubtitleItem[]) =>
  events.map(({ id, ...rest }) => rest);

describe("ASS time properties", () => {
  it("formatAssTime rounds to the nearest centisecond and parses back to that value", () => {
    fc.assert(
      fc.property(timeMs, (ms) => {
        expect(parseAssTime(formatAssTime(ms))).toBe(Math.round(ms / 10) * 10);
      }),
    );
  });

  it("formatAssTime is exact for centisecond-aligned values", () => {
    fc.assert(
      fc.property(csAlignedMs, (ms) => {
        expect(parseAssTime(formatAssTime(ms))).toBe(ms);
      }),
    );
  });

  it("formatAssTimeMs is exact for whole milliseconds", () => {
    fc.assert(
      fc.property(timeMs, (ms) => {
        expect(parseAssTime(formatAssTimeMs(ms))).toBe(ms);
      }),
    );
  });

  it("formatting a parsed time reproduces the same string", () => {
    fc.assert(
      fc.property(timeMs, (ms) => {
        const text = formatAssTime(ms);
        expect(formatAssTime(parseAssTime(text))).toBe(text);
      }),
    );
  });
});

describe("ASS serialize and parse properties", () => {
  // Contract: serializeAss turns each newline in Text into the literal `\N`,
  // and parseAss does not convert it back. Other fields come back unchanged,
  // with times rounded to centiseconds (the generator uses aligned times here).
  it("keeps event fields and text intact, except that newlines become \\N", () => {
    fc.assert(
      fc.property(makeEventArb(csAlignedMs), (event) => {
        const script: AssScript = {
          info: {},
          styleFormat: DEFAULT_STYLE_FORMAT,
          styles: [{ ...createStyleValues() }],
          events: [{ id: "generated", ...event }],
        };
        const parsed = withoutIds(parseAss(serializeAss(script)).events);
        expect(parsed).toEqual([
          { ...event, text: event.text.replace(/\r?\n/g, "\\N") },
        ]);
      }),
    );
  });

  it("serializing a parsed script is idempotent", () => {
    fc.assert(
      fc.property(scriptArb, (script) => {
        const once = serializeAss(script);
        expect(serializeAss(parseAss(once))).toBe(once);
      }),
    );
  });

  it("CRLF line endings and a UTF-8 BOM parse to the same script", () => {
    fc.assert(
      fc.property(scriptArb, (script) => {
        const lf = serializeAss(script);
        const expected = parseWithoutIds(lf);
        const crlf = lf.replace(/\n/g, "\r\n");
        for (const variant of [crlf, `\uFEFF${lf}`, `\uFEFF${crlf}`]) {
          expect(parseWithoutIds(variant)).toEqual(expected);
        }
      }),
    );
  });
});

const parseWithoutIds = (content: string) => {
  const { events, ...rest } = parseAss(content);
  return { ...rest, events: withoutIds(events) };
};

const createStyleValues = () =>
  Object.fromEntries(DEFAULT_STYLE_FORMAT.map((name) => [name, "0"]));

describe("encodeAssText properties", () => {
  const lineText = fc
    .array(fc.constantFrom("a", "é", "\r\n", "\n", "\r"), { maxLength: 20 })
    .map((parts) => parts.join(""));

  it("normalises line endings and adds the BOM only when requested", () => {
    fc.assert(
      fc.property(lineText, fc.boolean(), (text, crlf) => {
        const lineEnding = crlf ? "crlf" : "lf";
        const lf = text.replace(/\r\n/g, "\n");
        const body = crlf ? lf.replace(/\n/g, "\r\n") : lf;
        expect(encodeAssText(text, { bom: false, lineEnding })).toBe(body);
        expect(encodeAssText(text, { bom: true, lineEnding })).toBe(
          `\uFEFF${body}`,
        );
      }),
    );
  });
});

describe("exportFileName properties", () => {
  // Video stems keep `$` and `&` on purpose: they are legal file name characters.
  const videoStem = fc.stringMatching(/^[A-Za-z0-9$&'`_-]{1,20}$/);
  const videoExt = fc.constantFrom(".mkv", ".mp4", ".MOV", "");

  it("uses the video name without its extension for {video}", () => {
    fc.assert(
      fc.property(videoStem, videoExt, (stem, ext) => {
        expect(exportFileName("{video}", `${stem}${ext}`)).toBe(`${stem}.ass`);
        expect(exportFileName("{video}.ass", `${stem}${ext}`)).toBe(
          `${stem}.ass`,
        );
      }),
    );
  });

  it("falls back to subtitles when no video is open", () => {
    expect(exportFileName("{video}", null)).toBe("subtitles.ass");
  });

  it("always ends with .ass and contains no illegal file name characters", () => {
    fc.assert(
      fc.property(
        fc.string(),
        fc.option(fc.string(), { nil: null }),
        (pattern, video) => {
          const name = exportFileName(pattern, video);
          expect(name).toMatch(/\.ass$/i);
          expect(
            [...name].every(
              (ch) => ch.charCodeAt(0) >= 0x20 && !'\\/:*?"<>|'.includes(ch),
            ),
          ).toBe(true);
        },
      ),
    );
  });
});
