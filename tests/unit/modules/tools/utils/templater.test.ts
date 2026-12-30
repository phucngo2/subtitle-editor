import { describe, expect, it } from "vitest";
import { createEmptyScript, createSubtitleItem } from "@/modules/ass/utils/ass";
import type { AssScript, SubtitleItem } from "@/modules/ass/utils/types";
import {
  applyTemplates,
  evaluateExpression,
  parseTemplate,
  removeGeneratedLines,
  type TextMeasure,
} from "@/modules/tools/utils/templater";

// Every character is half the font size wide, and lines are as tall as the font size.
const measure: TextMeasure = (text, style) => ({
  width: (Array.from(text).length * Number(style.Fontsize)) / 2,
  height: Number(style.Fontsize),
});

const template = (
  effect: string,
  text: string,
  overrides: Partial<SubtitleItem> = {},
) =>
  createSubtitleItem({
    start: 0,
    end: 0,
    comment: true,
    effect,
    text,
    ...overrides,
  });

const scriptWith = (events: SubtitleItem[]): AssScript => {
  const script = createEmptyScript();
  script.info = { ...script.info, PlayResX: "640", PlayResY: "360" };
  script.styles = [
    {
      ...script.styles[0],
      Name: "Default",
      Fontsize: "20",
      Alignment: "2",
      MarginL: "10",
      MarginR: "10",
      MarginV: "10",
      ScaleX: "100",
      ScaleY: "100",
      Spacing: "0",
    },
  ];
  script.events = events;
  return script;
};

const karaoke = (text: string) =>
  createSubtitleItem({ id: "k", start: 1000, end: 2000, text });

const generated = (script: AssScript) =>
  script.events.filter((event) => event.effect === "fx");

describe("template parsing", () => {
  it("reads the class and modifiers", () => {
    expect(
      parseTemplate(template("template syl noblank fx paint loop 3 all", "")),
    ).toMatchObject({
      kind: "syl",
      noblank: true,
      fx: "paint",
      loop: 3,
      all: true,
    });
    expect(parseTemplate(template("karaoke", ""))).toBeNull();
    expect(parseTemplate(template("template char", ""))).toEqual({
      error: 'Unknown template class "char". Use pre-line, line, syl or furi.',
    });
  });
});

describe("template expressions", () => {
  const scope = {
    vars: { start: 100, style: "Main" },
    functions: { max: (...a: unknown[]) => Math.max(...(a as number[])) },
  };

  it("follows arithmetic precedence and supports functions and text", () => {
    expect(evaluateExpression("1 + 2 * 3 ^ 2", scope)).toBe(19);
    expect(evaluateExpression("-(start - 40) / 2", scope)).toBe(-30);
    expect(evaluateExpression("max(1, start, 7) % 30", scope)).toBe(10);
    expect(evaluateExpression('"\\\\fs" + 20', scope)).toBe("\\\\fs20");
  });

  it("rejects anything that is not arithmetic", () => {
    expect(() => evaluateExpression("alert(1)", scope)).toThrow(
      'Unknown function "alert"',
    );
    expect(() => evaluateExpression("window", scope)).toThrow(
      'Unknown variable "window"',
    );
    expect(() => evaluateExpression("1 +", scope)).toThrow();
  });
});

describe("applyTemplates", () => {
  it("positions syllables like karaskel and comments out the source line", () => {
    const result = applyTemplates(
      scriptWith([
        template(
          "template syl",
          "{\\an5\\pos($scenter,$smiddle)\\t($start,$end,\\fscx120)}",
        ),
        karaoke("{\\k10}ab{\\k20}c"),
      ]),
      measure,
    );
    // The line is 30px wide, centred between the 10px margins; its top sits above the bottom margin.
    expect(
      generated(result.script).map((event) => [
        event.text,
        event.start,
        event.end,
      ]),
    ).toEqual([
      ["{\\an5\\pos(315,340)\\t(0,100,\\fscx120)}ab", 1000, 2000],
      ["{\\an5\\pos(330,340)\\t(100,300,\\fscx120)}c", 1000, 2000],
    ]);
    expect(
      result.script.events.find((event) => event.id === "k"),
    ).toMatchObject({
      comment: true,
      effect: "karaoke",
    });
    expect(result).toMatchObject({
      karaokeLines: 1,
      generated: 2,
      templates: 1,
      warnings: [],
    });

    // Applying again replaces the earlier output instead of adding to it.
    expect(
      generated(applyTemplates(result.script, measure).script),
    ).toHaveLength(2);
  });

  it("retimes, relayers, filters by inline-fx and skips blank syllables", () => {
    const result = applyTemplates(
      scriptWith([
        template(
          "template syl noblank fx paint",
          '!retime("syl",-100,50)!!relayer(3)!{\\fad(100,50)}',
        ),
        karaoke("{\\k10}a {\\k20\\-paint}b{\\k10} {\\k5}c"),
      ]),
      measure,
    );
    expect(
      generated(result.script).map((event) => [
        event.text,
        event.start,
        event.end,
        event.layer,
      ]),
    ).toEqual([
      ["{\\fad(100,50)}b", 1000, 1350, 3],
      ["{\\fad(100,50)}c", 1300, 1500, 3],
    ]);
  });

  it("builds pre-line and line templates", () => {
    const result = applyTemplates(
      scriptWith([
        template("template pre-line", "{\\fad(200,200)}"),
        template("template line", "{\\k$kdur}"),
        karaoke("{\\k10}ab{\\kf20}c"),
      ]),
      measure,
    );
    expect(generated(result.script).map((event) => event.text)).toEqual([
      "{\\fad(200,200)}{\\k10}ab{\\kf20}c",
      "{\\k10}ab{\\k20}c",
    ]);
  });

  it("lays out furigana with an automatic half-size style", () => {
    const result = applyTemplates(
      scriptWith([
        template("template furi", "{\\an5\\pos($center,$middle)}"),
        karaoke("{\\k10}明|あ{\\k10}#|し"),
      ]),
      measure,
    );
    // The two half-size 5px furigana are as wide as the 10px main character, so they centre over it.
    expect(
      generated(result.script).map((event) => [event.text, event.style]),
    ).toEqual([
      ["{\\an5\\pos(317.5,325)}あ", "Default-furigana"],
      ["{\\an5\\pos(322.5,325)}し", "Default-furigana"],
    ]);
    expect(
      result.script.styles.map((style) => [style.Name, style.Fontsize]),
    ).toEqual([
      ["Default", "20"],
      ["Default-furigana", "10"],
    ]);
  });

  it("reports invalid templates and undoes a previous apply", () => {
    const result = applyTemplates(
      scriptWith([template("template syl", "!nope(1)!"), karaoke("{\\k10}a")]),
      measure,
    );
    expect(result.warnings).toEqual([
      'Template "template syl": Unknown function "nope"',
    ]);
    const removed = removeGeneratedLines(result.script);
    expect(removed.events.find((event) => event.id === "k")).toMatchObject({
      comment: false,
    });
  });
});
