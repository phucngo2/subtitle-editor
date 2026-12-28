import { describe, expect, it } from "vitest";
import { createSubtitleItem } from "@/modules/ass/utils/ass";
import {
  assTextToCue,
  parseCueScript,
  parseCues,
  subtitleFormatOf,
} from "@/modules/ass/utils/cues";
import {
  filterSubtitles,
  isFilterActive,
} from "@/modules/subtitles/utils/subtitles";

describe("SRT and WebVTT import", () => {
  it("reads SRT cues with formatting, entities and Windows line endings", () => {
    const srt =
      '\uFEFF1\r\n00:00:01,500 --> 00:00:03,000\r\n<i>Hello</i> &amp; <font color="#FF8000">bye</font>\r\nthere\r\n\r\n' +
      "2\r\n00:00:04,000 --> 00:00:05,250\r\nSecond\r\n";

    expect(parseCues(srt, "srt")).toEqual([
      {
        start: 1500,
        end: 3000,
        text: "{\\i1}Hello{\\i0} & {\\c&H0080FF&}bye{\\c}\\Nthere",
        name: "",
      },
      { start: 4000, end: 5250, text: "Second", name: "" },
    ]);
  });

  it("reads WebVTT cues with short times, settings, voices and skips notes", () => {
    const vtt = [
      "WEBVTT - title",
      "",
      "NOTE a comment",
      "",
      "intro",
      "01:02.000 --> 01:04.500 align:start line:10%",
      "<v Alice>Hi <b>there</b></v>",
      "",
      "bad --> times",
      "ignored",
    ].join("\n");

    expect(parseCues(vtt, "vtt")).toEqual([
      { start: 62000, end: 64500, text: "Hi {\\b1}there{\\b0}", name: "Alice" },
    ]);
  });

  it("builds a script on the given style library and rejects empty files", () => {
    const script = parseCueScript(
      "1\n00:00:00,000 --> 00:00:01,000\nA\n",
      "srt",
    );
    expect(script.events).toHaveLength(1);
    expect(script.events[0].style).toBe("Default");
    expect(() => parseCueScript("nothing here", "srt")).toThrow(
      "No SRT subtitles found.",
    );
  });

  it("detects the format from the file name", () => {
    expect(subtitleFormatOf("Episode.SRT")).toBe("srt");
    expect(subtitleFormatOf("a.vtt")).toBe("vtt");
    expect(subtitleFormatOf("a.ssa")).toBe("ass");
    expect(subtitleFormatOf("a.txt")).toBeNull();
  });
});

describe("ASS text to cue text", () => {
  it("keeps basic formatting, drops other tags and closes open tags", () => {
    expect(
      assTextToCue("{\\an8\\i1\\bord2}Hi{\\i0} {\\b700}bold\\Nnext{\\u1}line"),
    ).toBe("<i>Hi</i> <b>bold\nnext<u>line</u></b>");
  });

  it("closes every open tag on \\r", () => {
    expect(assTextToCue("{\\i1\\s1}a{\\r}b")).toBe("<i><s>a</s></i>b");
  });
});

describe("subtitle list filter", () => {
  const events = [
    createSubtitleItem({
      id: "a",
      start: 0,
      end: 1,
      text: "{\\i1}Hello",
      style: "Main",
      name: "Alice",
    }),
    createSubtitleItem({
      id: "b",
      start: 0,
      end: 1,
      text: "Bye",
      style: "Sign",
      effect: "Banner",
    }),
    createSubtitleItem({
      id: "c",
      start: 0,
      end: 1,
      text: "Note",
      style: "Main",
      comment: true,
    }),
  ];
  const ids = (filter: Parameters<typeof filterSubtitles>[1]) =>
    filterSubtitles(events, filter).map((event) => event.id);
  const none = { query: "", styles: [], hideComments: false };

  it("returns the same array when no filter is set", () => {
    expect(isFilterActive(none)).toBe(false);
    expect(filterSubtitles(events, none)).toBe(events);
  });

  it("matches visible text, actor and effect ignoring case and tags", () => {
    expect(ids({ ...none, query: "hello" })).toEqual(["a"]);
    expect(ids({ ...none, query: "ALICE" })).toEqual(["a"]);
    expect(ids({ ...none, query: "banner" })).toEqual(["b"]);
    expect(ids({ ...none, query: "i1" })).toEqual([]);
  });

  it("combines styles and hidden comments", () => {
    expect(ids({ ...none, styles: ["Main"] })).toEqual(["a", "c"]);
    expect(ids({ ...none, styles: ["Main"], hideComments: true })).toEqual([
      "a",
    ]);
  });
});
