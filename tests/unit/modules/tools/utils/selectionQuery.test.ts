import { describe, expect, it } from "vitest";
import { createSubtitleItem } from "@/modules/ass/utils/ass";
import {
  DEFAULT_SELECTION_QUERY,
  combineSelection,
  getRegexError,
  selectByQuery,
  type SelectionQuery,
} from "@/modules/tools/utils/selectionQuery";

const query = (overrides: Partial<SelectionQuery>): SelectionQuery => ({
  ...DEFAULT_SELECTION_QUERY,
  ...overrides,
});

const a = createSubtitleItem({
  id: "a",
  start: 0,
  end: 1000,
  text: "Hello {\\an8}World",
  name: "Alice",
  style: "Top",
  layer: 1,
  effect: "karaoke",
});
const b = createSubtitleItem({
  id: "b",
  start: 900,
  end: 2000,
  text: "hello again",
  name: "Bob",
  style: "Default",
  comment: true,
});
const c = createSubtitleItem({ id: "c", start: 3000, end: 4000, text: "Far" });
const events = [a, b, c];

describe("selectByQuery", () => {
  it("matches plain text literally, ignoring case by default", () => {
    expect(selectByQuery(events, query({ text: "HELLO" }))).toEqual(["a", "b"]);
    expect(
      selectByQuery(events, query({ text: "Hello", matchCase: true })),
    ).toEqual(["a"]);
    expect(
      selectByQuery(events, query({ text: "HELLO", matchCase: true })),
    ).toEqual([]);
  });

  it("treats regex metacharacters as text unless regex is on", () => {
    expect(selectByQuery(events, query({ text: "{\\an8}" }))).toEqual(["a"]);
    expect(
      selectByQuery(events, query({ text: "^hello again$", useRegex: true })),
    ).toEqual(["b"]);
    expect(
      selectByQuery(events, query({ text: "^hello", useRegex: true })),
    ).toEqual(["a", "b"]);
  });

  it("keeps subtitles that overlap a time range, not only ones inside it", () => {
    expect(
      selectByQuery(events, query({ range: { start: 950, end: 1000 } })),
    ).toEqual(["a", "b"]);
    expect(
      selectByQuery(events, query({ range: { start: 1000, end: 3000 } })),
    ).toEqual(["b"]);
  });

  it("filters by style, actor, effect and layer together", () => {
    expect(
      selectByQuery(
        events,
        query({ style: "Top", actor: "ali", effect: "KARA", layer: 1 }),
      ),
    ).toEqual(["a"]);
    expect(
      selectByQuery(events, query({ layer: 1, style: "Default" })),
    ).toEqual([]);
  });

  it("drops comments when they are excluded", () => {
    expect(
      selectByQuery(events, query({ text: "hello", includeComments: false })),
    ).toEqual(["a"]);
  });

  it("throws on an invalid regex", () => {
    expect(() =>
      selectByQuery(events, query({ text: "(", useRegex: true })),
    ).toThrow();
    expect(getRegexError("(", true)).toEqual(expect.any(String));
    expect(getRegexError("(", false)).toBeNull();
  });
});

describe("combineSelection", () => {
  const ids = ["a", "b", "c"];

  it("replaces, adds or narrows the current selection", () => {
    expect(combineSelection(events, ["a"], ["b"], "replace")).toEqual(["b"]);
    expect(combineSelection(events, ["c"], ["a"], "add")).toEqual(["a", "c"]);
    expect(combineSelection(events, ["a", "b"], ["b", "c"], "narrow")).toEqual([
      "b",
    ]);
    expect(combineSelection(events, ids, [], "narrow")).toEqual([]);
  });
});
