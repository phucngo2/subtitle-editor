import { highlightSegments } from "@/modules/tools/utils/findReplace";
import { overrideTagName } from "./overrideTags";

type Segment = { text: string; tag: boolean; match: boolean };

/** Splits text at ASS tag names and find-match boundaries without changing its contents. */
export const tagHighlightSegments = (
  text: string,
  query: string,
  matchCase: boolean,
  highlightTags: boolean,
): Segment[] => {
  const ranges: { start: number; end: number }[] = [];
  let inBlock = false;
  if (highlightTags) {
    for (let i = 0; i < text.length; i++) {
      if (text[i] === "{") inBlock = true;
      else if (text[i] === "}") inBlock = false;
      else if (inBlock && text[i] === "\\") {
        const name = overrideTagName(text.slice(i));
        if (name) ranges.push({ start: i, end: i + name.length + 1 });
      }
    }
  }
  let offset = 0;
  const result: Segment[] = [];
  for (const part of highlightSegments(text, query, matchCase)) {
    const end = offset + part.text.length;
    const boundaries = [offset, end];
    for (const range of ranges) {
      if (range.start > offset && range.start < end)
        boundaries.push(range.start);
      if (range.end > offset && range.end < end) boundaries.push(range.end);
    }
    boundaries.sort((a, b) => a - b);
    for (let i = 0; i < boundaries.length - 1; i++) {
      const start = boundaries[i];
      const stop = boundaries[i + 1];
      if (start === stop) continue;
      result.push({
        text: text.slice(start, stop),
        tag: ranges.some((range) => start >= range.start && start < range.end),
        match: part.match,
      });
    }
    offset = end;
  }
  return result;
};
