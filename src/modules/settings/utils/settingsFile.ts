import { AUTOSAVE_KEY } from "@/modules/ass/utils/autosave";
import { PROJECT_KEY } from "@/modules/ass/utils/projectStorage";
import { STYLE_LIBRARY_KEY } from "@/modules/styles/utils/styleLibrary";

/** Saved work that settings export, import and reset must leave alone. */
const DATA_KEYS = new Set([PROJECT_KEY, STYLE_LIBRARY_KEY, AUTOSAVE_KEY]);

const FORMAT = "subtitle-editor-settings";
const VERSION = 1;

type SettingsStorage = Pick<
  Storage,
  "length" | "key" | "getItem" | "setItem" | "removeItem"
>;

const defaultStorage = (): SettingsStorage => globalThis.localStorage;

/** Storage keys that hold settings (everything except saved work). */
const settingKeys = (storage: SettingsStorage) => {
  const keys: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (key && !DATA_KEYS.has(key)) keys.push(key);
  }
  return keys;
};

/** Serializes every setting as JSON. Values are kept as the raw stored strings. */
export const exportSettings = (storage: SettingsStorage = defaultStorage()) => {
  const settings: Record<string, string> = {};
  for (const key of settingKeys(storage)) {
    const value = storage.getItem(key);
    if (value !== null) settings[key] = value;
  }
  return JSON.stringify(
    { format: FORMAT, version: VERSION, settings },
    null,
    2,
  );
};

/**
 * Replaces the current settings with those in `content`.
 * Throws if the content is not a settings file. Returns the number of settings applied.
 */
export const importSettings = (
  content: string,
  storage: SettingsStorage = defaultStorage(),
): number => {
  let data: unknown;
  try {
    data = JSON.parse(content);
  } catch {
    throw new Error("The file is not valid JSON.");
  }
  const record = data as { format?: unknown; settings?: unknown };
  if (
    !record ||
    typeof record !== "object" ||
    record.format !== FORMAT ||
    !record.settings ||
    typeof record.settings !== "object"
  ) {
    throw new Error("The file is not a Subtitle Editor settings file.");
  }
  const entries = Object.entries(
    record.settings as Record<string, unknown>,
  ).filter(
    (entry): entry is [string, string] =>
      typeof entry[1] === "string" && !DATA_KEYS.has(entry[0]),
  );
  for (const key of settingKeys(storage)) storage.removeItem(key);
  for (const [key, value] of entries) storage.setItem(key, value);
  return entries.length;
};

/** Removes every setting so the app starts from its defaults on next load. */
export const resetSettings = (storage: SettingsStorage = defaultStorage()) => {
  for (const key of settingKeys(storage)) storage.removeItem(key);
};
