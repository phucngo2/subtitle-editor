import { createEmptyScript } from "./ass";
import type { AssScript, AssStyle } from "./types";

export const createStyle = (name: string): AssStyle => ({
  ...createEmptyScript().styles[0],
  Name: name,
});

export const uniqueStyleName = (
  styles: AssStyle[],
  base = "New style",
): string => {
  const names = new Set(styles.map((style) => style.Name?.toLowerCase()));
  let name = base;
  for (let suffix = 2; names.has(name.toLowerCase()); suffix += 1)
    name = `${base} ${suffix}`;
  return name;
};

/** ASS stores inverted alpha followed by BGR; the picker uses RGBA. */
export const assColorToHex = (value: string): string => {
  const match = /^&H([0-9a-f]{8})&?$/i.exec(value);
  if (!match) throw new Error("Use an ASS colour in &HAABBGGRR format.");
  const [, hex] = match;
  const alpha = (255 - Number.parseInt(hex.slice(0, 2), 16))
    .toString(16)
    .padStart(2, "0");
  return `#${hex.slice(6, 8)}${hex.slice(4, 6)}${hex.slice(2, 4)}${alpha}`.toUpperCase();
};

export const hexToAssColor = (value: string): string => {
  if (!/^#[0-9a-f]{8}$/i.test(value))
    throw new Error("Use a colour in #RRGGBBAA format.");
  const alpha = (255 - Number.parseInt(value.slice(7, 9), 16))
    .toString(16)
    .padStart(2, "0");
  return `&H${alpha}${value.slice(5, 7)}${value.slice(3, 5)}${value.slice(1, 3)}`.toUpperCase();
};

export const saveStyle = (
  script: AssScript,
  originalName: string | null,
  draft: AssStyle,
): AssScript => {
  const name = draft.Name?.trim();
  if (!name || /[,\r\n]/.test(name))
    throw new Error("Enter a style name without commas or line breaks.");
  if (Object.values(draft).some((value) => /[,\r\n]/.test(value))) {
    throw new Error("Style fields cannot contain commas or line breaks.");
  }
  if (
    originalName !== null &&
    !script.styles.some((style) => style.Name === originalName)
  ) {
    throw new Error("This style no longer exists.");
  }
  if (
    script.styles.some(
      (style) =>
        style.Name !== originalName &&
        style.Name?.toLowerCase() === name.toLowerCase(),
    )
  ) {
    throw new Error("A style with this name already exists.");
  }
  const saved = { ...draft, Name: name };
  return {
    ...script,
    styleFormat: [...new Set([...script.styleFormat, ...Object.keys(saved)])],
    styles:
      originalName === null
        ? [...script.styles, saved]
        : script.styles.map((style) =>
            style.Name === originalName ? saved : style,
          ),
    events:
      originalName === null
        ? script.events
        : script.events.map((event) =>
            event.style === originalName ? { ...event, style: name } : event,
          ),
  };
};

export const deleteStyle = (
  script: AssScript,
  name: string,
  replacement: string | null,
): AssScript => {
  if (!script.styles.some((style) => style.Name === name))
    throw new Error("This style no longer exists.");
  if (script.styles.length === 1)
    throw new Error("Keep at least one style in the script.");
  const used = script.events.some((event) => event.style === name);
  if (
    used &&
    (!replacement ||
      replacement === name ||
      !script.styles.some((style) => style.Name === replacement))
  ) {
    throw new Error(
      "Choose a replacement style for subtitles using this style.",
    );
  }
  return {
    ...script,
    styles: script.styles.filter((style) => style.Name !== name),
    events: script.events.map((event) =>
      event.style === name && replacement
        ? { ...event, style: replacement }
        : event,
    ),
  };
};
