import { describe, expect, it } from "vitest";
import { HOTKEYS, type HotkeyId } from "@/modules/hotkeys/config/hotkeys";
import {
  eventToBinding,
  findActionForBinding,
  findHotkeyConflict,
  formatBinding,
  resolveBindings,
} from "@/modules/hotkeys/utils/hotkeys";

const press = (init: KeyboardEventInit) => new KeyboardEvent("keydown", init);

describe("eventToBinding", () => {
  it("treats Ctrl and Cmd as the same modifier and orders modifiers consistently", () => {
    expect(
      eventToBinding(press({ key: "S", metaKey: true, shiftKey: true })),
    ).toBe("mod+shift+s");
    expect(eventToBinding(press({ key: "s", ctrlKey: true }))).toBe("mod+s");
  });

  it("matches keypad keys by physical code and returns null for lone modifiers", () => {
    expect(
      eventToBinding(press({ key: "8", code: "Numpad8", ctrlKey: true })),
    ).toBe("mod+numpad8");
    expect(eventToBinding(press({ key: "Shift", shiftKey: true }))).toBeNull();
  });
});

describe("resolveBindings and conflicts", () => {
  it("applies overrides on top of the defaults", () => {
    const bindings = resolveBindings({ "edit.undo": ["mod+u"] });
    expect(bindings["edit.undo"]).toEqual(["mod+u"]);
    expect(bindings["edit.redo"]).toEqual(
      HOTKEYS.find((d) => d.id === "edit.redo")?.keys,
    );
  });

  it("reports which action already owns a binding", () => {
    const bindings = resolveBindings({});
    expect(findActionForBinding(bindings, "mod+z")).toBe("edit.undo");
    expect(findHotkeyConflict(bindings, "mod+z")).toBe("Undo");
    expect(findHotkeyConflict(bindings, "mod+alt+shift+q")).toBeNull();
  });

  it("formats bindings for display", () => {
    expect(formatBinding("mod+shift+s")).toBe("Ctrl/Cmd + Shift + S");
    expect(formatBinding("mod+numpad8")).toBe("Ctrl/Cmd + Numpad 8");
  });

  it("keeps every default id resolvable, leaving only Insert before and Swap unbound", () => {
    const bindings = resolveBindings({});
    const ids = HOTKEYS.map((d) => d.id) as HotkeyId[];
    for (const id of ids) expect(Array.isArray(bindings[id])).toBe(true);
    const unbound = ids.filter((id) => bindings[id].length === 0);
    expect(unbound).toEqual(["subtitle.insertBefore", "subtitle.swap"]);
  });
});
