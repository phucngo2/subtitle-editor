const BLOCK_PATTERN = /\{([^}]*)\}/g;

// Longest names first: some tags take text arguments, such as \fnArial and \rDefault.
export const TAG_NAMES = [
  "alpha",
  "iclip",
  "fscx",
  "fscy",
  "xbord",
  "ybord",
  "xshad",
  "yshad",
  "blur",
  "bord",
  "shad",
  "clip",
  "move",
  "fade",
  "pbo",
  "pos",
  "org",
  "fad",
  "fsp",
  "frx",
  "fry",
  "frz",
  "fax",
  "fay",
  "1c",
  "2c",
  "3c",
  "4c",
  "1a",
  "2a",
  "3a",
  "4a",
  "an",
  "be",
  "fn",
  "fs",
  "fr",
  "fe",
  "kf",
  "Kf",
  "ko",
  "kt",
  "b",
  "i",
  "u",
  "s",
  "c",
  "a",
  "k",
  "K",
  "q",
  "r",
  "t",
  "p",
];

export const overrideTagName = (tag: string): string => {
  if (!tag.startsWith("\\")) return "";
  const body = tag.slice(1);
  return (
    TAG_NAMES.find((name) => body.startsWith(name)) ??
    /^(\d?[a-zA-Z]+)/.exec(body)?.[1] ??
    ""
  );
};

/** Split only at top-level backslashes, keeping transform arguments intact. */
const mapBlockTags = (
  block: string,
  transform: (tag: string) => string,
): string => {
  let result = "";
  let start = 0;
  while (start < block.length) {
    const tagStart = block.indexOf("\\", start);
    if (tagStart === -1) return result + block.slice(start);
    result += block.slice(start, tagStart);
    const name = overrideTagName(block.slice(tagStart));
    const textArgument = name === "fn" || name === "r";
    let end = tagStart + 1;
    let depth = 0;
    while (end < block.length) {
      const character = block[end];
      if (!textArgument && character === "(") depth++;
      else if (!textArgument && character === ")" && depth > 0) depth--;
      else if (character === "\\" && depth === 0) break;
      end++;
    }
    result += transform(block.slice(tagStart, end));
    start = end;
  }
  return result;
};

/** Transform top-level override tags without changing surrounding text or nested tags. */
export const mapOverrideTags = (
  text: string,
  transform: (tag: string) => string,
): string =>
  text.replace(BLOCK_PATTERN, (whole, block: string) => {
    const mapped = mapBlockTags(block, transform);
    return mapped === block ? whole : mapped === "" ? "" : `{${mapped}}`;
  });

/** Return top-level tags in order; a transform and its contents form one tag. */
export const listOverrideTags = (text: string): string[] => {
  const tags: string[] = [];
  mapOverrideTags(text, (tag) => {
    tags.push(tag.trim());
    return tag;
  });
  return tags;
};
