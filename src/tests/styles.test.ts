import { createStore } from "jotai";
import { describe, expect, it } from "vitest";
import { redoAtom, scriptAtom, undoAtom } from "../state/script";
import { createEmptyScript, createSubtitleItem, parseAss, serializeAss } from "../utils/ass/ass";
import { loadStyleLibrary, saveStyleLibrary, STYLE_LIBRARY_KEY } from "../utils/ass/styleLibrary";
import { assColorToHex, createStyle, deleteStyle, hexToAssColor, saveStyle, uniqueStyleName } from "../utils/ass/styles";

describe("style colours", () => {
  it("converts BGR ordering and inverted opacity in both directions", () => {
    expect(assColorToHex("&H80123456")).toBe("#5634127F");
    expect(hexToAssColor("#5634127f")).toBe("&H80123456");
    expect(assColorToHex("&H000000FF")).toBe("#FF0000FF");
    expect(hexToAssColor("#12345600")).toBe("&HFF563412");
    expect(() => hexToAssColor("#bad")).toThrow();
    expect(() => assColorToHex("not a colour")).toThrow();
  });
});

describe("script styles", () => {
  it("saves a renamed style and its subtitle references as one undoable edit", () => {
    const store = createStore();
    const initial = createEmptyScript();
    initial.events = [createSubtitleItem({ start: 0, end: 1000 })];
    store.set(scriptAtom, initial);
    const saved = saveStyle(initial, "Default", { ...initial.styles[0], Name: "Main", Fontsize: "64" });
    store.set(scriptAtom, saved);
    expect(store.get(scriptAtom).events[0].style).toBe("Main");
    expect(store.get(scriptAtom).styles[0].Fontsize).toBe("64");
    store.set(undoAtom);
    expect(store.get(scriptAtom)).toEqual(initial);
    store.set(redoAtom);
    expect(store.get(scriptAtom)).toEqual(saved);
  });

  it("retains imported custom fields and adds edited columns to ASS export", () => {
    const script = parseAss("[V4+ Styles]\nFormat: Name, Fontname, Custom\nStyle: Default,Arial,keep");
    const saved = saveStyle(script, "Default", { ...script.styles[0], Fontsize: "52", PrimaryColour: "&H80123456" });
    const reparsed = parseAss(serializeAss(saved));
    expect(reparsed.styles[0]).toEqual(saved.styles[0]);
    expect(reparsed.styles[0].Custom).toBe("keep");
  });

  it("creates independent styles with unique names and rejects invalid or duplicate names", () => {
    const script = createEmptyScript();
    const name = uniqueStyleName(script.styles, "Default");
    const added = saveStyle(script, null, createStyle(name));
    expect(added.styles.map((style) => style.Name)).toEqual(["Default", "Default 2"]);
    expect(script.styles).toHaveLength(1);
    expect(() => saveStyle(added, "Default 2", createStyle("default"))).toThrow("already exists");
    for (const invalid of ["", " ", "Comma,name", "Two\nlines"]) {
      expect(() => saveStyle(script, null, createStyle(invalid))).toThrow();
    }
    expect(() => saveStyle(script, "Missing", createStyle("Renamed"))).toThrow("no longer exists");
  });

  it("requires a valid replacement for used styles and protects the last style", () => {
    const initial = createEmptyScript();
    expect(() => deleteStyle(initial, "Default", null)).toThrow("at least one");
    const script = saveStyle(initial, null, createStyle("Other"));
    script.events = [createSubtitleItem({ start: 0, end: 1000 })];
    expect(() => deleteStyle(script, "Default", null)).toThrow("replacement");
    expect(() => deleteStyle(script, "Default", "Missing")).toThrow("replacement");
    expect(() => deleteStyle(script, "Default", "Default")).toThrow("replacement");
    const result = deleteStyle(script, "Default", "Other");
    expect(result.styles.map((style) => style.Name)).toEqual(["Other"]);
    expect(result.events[0].style).toBe("Other");
    expect(script.events[0].style).toBe("Default");
    expect(deleteStyle(script, "Other", null).styles).toHaveLength(1);
  });
});

describe("style library persistence", () => {
  const memoryStorage = () => {
    const data = new Map<string, string>();
    return {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
    };
  };

  it("round-trips saved styles and ignores missing or corrupt data", () => {
    const storage = memoryStorage();
    expect(loadStyleLibrary(storage)).toBeNull();

    const styles = [{ Name: "Top", Fontname: "Noto Sans" }];
    saveStyleLibrary(styles, storage);
    expect(loadStyleLibrary(storage)).toEqual(styles);

    storage.setItem(STYLE_LIBRARY_KEY, "{not json");
    expect(loadStyleLibrary(storage)).toBeNull();
    storage.setItem(STYLE_LIBRARY_KEY, "[]");
    expect(loadStyleLibrary(storage)).toBeNull();
  });
});
