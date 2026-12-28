import {
  mapOverrideTags,
  overrideTagName,
} from "@/modules/ass/utils/overrideTags";

export {
  listOverrideTags,
  overrideTagName,
} from "@/modules/ass/utils/overrideTags";

/**
 * Removes every override tag with the given name from the text. Blocks left empty are dropped.
 * `\fs` removes only `\fs` tags, not `\fscx` ones.
 */
export const removeOverrideTag = (text: string, name: string): string =>
  mapOverrideTags(text, (tag) => (overrideTagName(tag) === name ? "" : tag));

/**
 * Adds an override tag at the start of the text. When the text already begins with an override block, the tag
 * goes inside it. Any existing tag with the same name is removed first so the new value wins.
 */
export const addOverrideTag = (text: string, tag: string): string => {
  const name = overrideTagName(tag);
  if (name === "t") {
    return /^\{[^}]*\}/.test(text)
      ? text.replace(/^\{([^}]*)\}/, (_, block: string) => `{${block}${tag}}`)
      : `{${tag}}${text}`;
  }
  const cleaned = removeOverrideTag(text, name);
  return cleaned.startsWith("{")
    ? `{${tag}${cleaned.slice(1)}`
    : `{${tag}}${cleaned}`;
};
