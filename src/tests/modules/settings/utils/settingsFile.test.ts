import { describe, expect, it } from "vitest";
import { PROJECT_KEY } from "@/modules/ass/utils/projectStorage";
import {
  exportSettings,
  importSettings,
  resetSettings,
} from "@/modules/settings/utils/settingsFile";

const memoryStorage = (initial: Record<string, string> = {}) => {
  const data = new Map(Object.entries(initial));
  return {
    length: data.size,
    key: (index: number) => [...data.keys()][index] ?? null,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
    snapshot: () => Object.fromEntries(data),
  };
};

describe("settings file", () => {
  it("exports settings but not saved work, and imports them back", () => {
    const source = memoryStorage({
      "editor.spellCheck": "true",
      "newFile.playResX": "1280",
      [PROJECT_KEY]: "{}",
    });
    const content = exportSettings(source);
    expect(content).not.toContain(PROJECT_KEY);

    const target = memoryStorage({
      "editor.spellCheck": "false",
      [PROJECT_KEY]: "keep",
    });
    expect(importSettings(content, target)).toBe(2);
    expect(target.snapshot()).toEqual({
      "editor.spellCheck": "true",
      "newFile.playResX": "1280",
      [PROJECT_KEY]: "keep",
    });
  });

  it("rejects files that are not settings files without changing storage", () => {
    const storage = memoryStorage({ "editor.spellCheck": "true" });
    expect(() => importSettings('{"settings":{}}', storage)).toThrow(
      "not a Subtitle Editor settings file",
    );
    expect(() => importSettings("not json", storage)).toThrow("not valid JSON");
    expect(storage.snapshot()).toEqual({ "editor.spellCheck": "true" });
  });

  it("resets settings but keeps saved work", () => {
    const storage = memoryStorage({
      "editor.spellCheck": "true",
      [PROJECT_KEY]: "{}",
    });
    resetSettings(storage);
    expect(storage.snapshot()).toEqual({ [PROJECT_KEY]: "{}" });
  });
});
