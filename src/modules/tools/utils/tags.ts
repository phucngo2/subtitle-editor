const BLOCK_PATTERN = /\{([^}]*)\}/g;
const TAG_PATTERN = /\\(\d?[a-zA-Z]+)[^\\]*/g;

/** All override tags in a subtitle's text, in order, e.g. `\b1`, `\fs20`, `\pos(10,20)`. Duplicates are kept. */
export const listOverrideTags = (text: string): string[] => {
  const tags: string[] = [];
  for (const [, block] of text.matchAll(BLOCK_PATTERN)) {
    for (const [tag] of block.matchAll(TAG_PATTERN)) tags.push(tag.trim());
  }
  return tags;
};

/** The name of an override tag without its value: `\fs20` gives `fs`, `\1c&HFF&` gives `1c`. */
export const overrideTagName = (tag: string): string =>
  /^\\(\d?[a-zA-Z]+)/.exec(tag)?.[1] ?? "";

/**
 * Removes every override tag with the given name from the text. Blocks left empty are dropped.
 * `\fs` removes only `\fs` tags, not `\fscx` ones.
 */
export const removeOverrideTag = (text: string, name: string): string =>
  text.replace(BLOCK_PATTERN, (_, block: string) => {
    const kept = block.replace(TAG_PATTERN, (tag: string) =>
      overrideTagName(tag) === name ? "" : tag,
    );
    return kept.trim() === "" ? "" : `{${kept}}`;
  });

/**
 * Adds an override tag at the start of the text. When the text already begins with an override block, the tag
 * goes inside it. Any existing tag with the same name is removed first so the new value wins.
 */
export const addOverrideTag = (text: string, tag: string): string => {
  const cleaned = removeOverrideTag(text, overrideTagName(tag));
  return cleaned.startsWith("{")
    ? `{${tag}${cleaned.slice(1)}`
    : `{${tag}}${cleaned}`;
};
