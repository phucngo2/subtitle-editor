import { highlightSegments } from "@/modules/tools/utils/findReplace";
import type { SyntaxToken } from "@/modules/ass/config/syntax";
import { overrideTagName, TAG_NAMES } from "./overrideTags";

type Segment = {
  text: string;
  category: SyntaxToken;
  /** Spline endpoint of a drawing `b` command. */
  underline: boolean;
  match: boolean;
};

type Classification = { tokens: SyntaxToken[]; underline: boolean[] };

const LINE_BREAK = /[Nnh]/;
const DRAWING_COMMAND = /[mnlbspc]/;
const NUMBER = /[-+]?(?:\d+\.?\d*|\.\d+)/y;
const KARAOKE_VARIABLE = /\$[A-Za-z_]\w*/y;

/** Assigns a syntax token and spline-endpoint flag to every character of the text. */
const classify = (text: string, karaokeTemplate: boolean): Classification => {
  const n = text.length;
  const tokens: SyntaxToken[] = new Array<SyntaxToken>(n).fill("text");
  const underline: boolean[] = new Array<boolean>(n).fill(false);
  const set = (from: number, to: number, token: SyntaxToken) =>
    tokens.fill(token, from, to);

  let inBlock = false;
  let drawing = false;
  let command = "";
  // Coordinates seen since the last drawing command; decides X/Y and spline endpoints.
  let coord = 0;
  let i = 0;

  while (i < n) {
    const char = text[i];

    if (karaokeTemplate && char === "!") {
      const close = text.indexOf("!", i + 1);
      if (close !== -1) {
        set(i, close + 1, "karaokeTemplate");
        i = close + 1;
        continue;
      }
    }
    if (karaokeTemplate && char === "$") {
      KARAOKE_VARIABLE.lastIndex = i;
      const match = KARAOKE_VARIABLE.exec(text);
      if (match) {
        set(i, i + match[0].length, "karaokeVariable");
        i += match[0].length;
        continue;
      }
    }

    if (!inBlock) {
      if (char === "{") {
        const close = text.indexOf("}", i + 1);
        if (close === -1) {
          // An unclosed brace is an error to the end of the line.
          set(i, n, "error");
          break;
        }
        set(i, i + 1, "brace");
        inBlock = true;
        i++;
      } else if (char === "\\" && LINE_BREAK.test(text[i + 1] ?? "")) {
        set(i, i + 2, "linebreak");
        i += 2;
      } else if (drawing && DRAWING_COMMAND.test(char)) {
        set(i, i + 1, "drawingCommand");
        command = char;
        coord = 0;
        i++;
      } else if (drawing && /[-+.\d]/.test(char)) {
        NUMBER.lastIndex = i;
        const match = NUMBER.exec(text);
        const length = match?.[0].length ?? 1;
        set(i, i + length, coord % 2 === 0 ? "drawingX" : "drawingY");
        if (command === "b" && coord % 6 >= 4)
          underline.fill(true, i, i + length);
        coord++;
        i += length;
      } else {
        i++;
      }
      continue;
    }

    if (char === "}") {
      set(i, i + 1, "brace");
      inBlock = false;
      i++;
    } else if (char === "\\") {
      set(i, i + 1, "slash");
      const name = overrideTagName(text.slice(i));
      if (!name) {
        // A backslash with no tag name is an error.
        set(i, i + 1, "error");
        i++;
        continue;
      }
      const nameEnd = i + 1 + name.length;
      set(i + 1, nameEnd, TAG_NAMES.includes(name) ? "tag" : "error");
      i = nameEnd;

      // Parameters run until the next tag or the end of the block; parentheses keep their own color.
      const paramStart = i;
      while (i < n && text[i] !== "\\" && text[i] !== "}") {
        set(i, i + 1, text[i] === "(" || text[i] === ")" ? "slash" : "param");
        i++;
      }
      if (name === "p") {
        drawing = parseFloat(text.slice(paramStart, i)) > 0;
        command = "";
        coord = 0;
      }
    } else if (char === "(" || char === ")") {
      set(i, i + 1, "slash");
      i++;
    } else {
      set(i, i + 1, "comment");
      i++;
    }
  }
  return { tokens, underline };
};

/** Karaoke template lines have an effect that starts with "template". */
export const isKaraokeTemplateEffect = (effect: string) =>
  /^template/i.test(effect.trim());

/** Splits text at syntax and find-match boundaries without changing its contents. */
export const tagHighlightSegments = (
  text: string,
  query: string,
  matchCase: boolean,
  highlightTags: boolean,
  karaokeTemplate = false,
  useRegex = false,
): Segment[] => {
  const classification = highlightTags ? classify(text, karaokeTemplate) : null;
  const sameStyle = (a: number, b: number) =>
    !classification ||
    (classification.tokens[a] === classification.tokens[b] &&
      classification.underline[a] === classification.underline[b]);
  const result: Segment[] = [];
  let offset = 0;
  for (const part of highlightSegments(text, query, matchCase, useRegex)) {
    const end = offset + part.text.length;
    let start = offset;
    for (let i = offset + 1; i <= end; i++) {
      if (i === end || !sameStyle(i, start)) {
        result.push({
          text: text.slice(start, i),
          category: classification?.tokens[start] ?? "text",
          underline: classification?.underline[start] ?? false,
          match: part.match,
        });
        start = i;
      }
    }
    offset = end;
  }
  return result;
};
