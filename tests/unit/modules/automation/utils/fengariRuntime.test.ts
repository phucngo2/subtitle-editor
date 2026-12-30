import { describe, expect, it } from "vitest";
import { createEmptyScript, createSubtitleItem } from "@/modules/ass/utils/ass";
import { SAMPLE_MACRO_SOURCE } from "@/modules/automation/config/sampleMacro";
import {
  applyMacroOutput,
  buildMacroInput,
} from "@/modules/automation/utils/luaBridge";
import { runWithFengari } from "@/modules/automation/utils/fengariRuntime";
import { EMPTY_LUA_MEDIA, type LuaRunRequest } from "@/modules/automation/types/lua";

const request = (
  code: string,
  macroIndex: number | null,
  input: string,
  media: LuaRunRequest["media"] = EMPTY_LUA_MEDIA,
): LuaRunRequest => ({ code, macroIndex, input, media });

describe("runWithFengari", () => {
  it("lists the macros a source registers", () => {
    const json = runWithFengari(request(SAMPLE_MACRO_SOURCE.code, null, "{}"));

    expect(JSON.parse(json).entries).toEqual([
      {
        name: "Shift selected by 1 second",
        description: "Adds 1000 ms to the start and end of each selected line",
        kind: "macro",
      },
    ]);
  });

  it("runs a macro on the selected line and returns the change", () => {
    const script = createEmptyScript();
    const picked = createSubtitleItem({ start: 1000, end: 2000, text: "hi" });
    const untouched = createSubtitleItem({ start: 5000, end: 6000 });
    const withLines = { ...script, events: [picked, untouched] };
    const input = buildMacroInput(withLines, [picked.id], {
      fps: 23.976,
      videoSize: null,
      audio: null,
      frameCount: 0,
      dialogs: [],
    });

    const json = runWithFengari(
      request(SAMPLE_MACRO_SOURCE.code, 0, input),
    );
    const result = applyMacroOutput(withLines, json);

    if (result.cancelled || !("script" in result)) {
      throw new Error("unexpected result");
    }
    expect(result.script.events[0]).toMatchObject({
      id: picked.id,
      start: 2000,
      end: 3000,
    });
    expect(result.script.events[1]).toBe(untouched);
    expect(result.summary.changed).toBe(1);
    expect(result.selected).toEqual([picked.id]);
  });

  it("uses real frame times for frame lookups on variable frame rate video", () => {
    const code = `
      aegisub.register_macro("Frame", "", function(subs, sel)
        subs[sel[1]].text = tostring(aegisub.frame_from_ms(150))
      end)
    `;
    const input = JSON.stringify({
      fps: 25,
      frame_count: 4,
      selected: ["a"],
      lines: [{ class: "dialogue", id: "a", text: "" }],
    });

    const json = runWithFengari(
      request(code, 0, input, {
        peaks: null,
        samples: null,
        frameTimes: [0, 40, 80, 200],
      }),
    );

    expect(JSON.parse(json).lines[0].text).toBe("2");
  });

  it("lists filters with their kind", () => {
    const code = `aegisub.register_filter("Trim", "Trims text", 10, function() end)`;

    const json = runWithFengari(request(code, null, "{}"));

    expect(JSON.parse(json).entries[0]).toMatchObject({
      name: "Trim",
      kind: "filter",
    });
  });

  it("reports a Lua error from the macro code", () => {
    expect(() => runWithFengari(request('error("boom")', null, "{}"))).toThrow(
      /boom/,
    );
  });
});
