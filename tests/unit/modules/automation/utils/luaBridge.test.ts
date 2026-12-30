import { describe, expect, it } from "vitest";
import { createEmptyScript, createSubtitleItem } from "@/modules/ass/utils/ass";
import type { AssScript } from "@/modules/ass/utils/types";
import {
  applyMacroOutput,
  buildMacroInput,
} from "@/modules/automation/utils/luaBridge";

const scriptWithLines = (): AssScript => {
  const script = createEmptyScript();
  return {
    ...script,
    events: [
      createSubtitleItem({ start: 1000, end: 2000, text: "first" }),
      createSubtitleItem({ start: 3000, end: 4000, text: "second" }),
    ],
  };
};

const CONTEXT = {
  fps: 23.976,
  videoSize: null,
  audio: null,
  frameCount: 0,
  dialogs: [],
};

/** Reads back the lines the macro input sent, as a macro would return them. */
const echoLines = (script: AssScript) =>
  JSON.parse(buildMacroInput(script, [], CONTEXT)).lines as Record<
    string,
    unknown
  >[];

/** Narrows to the applied result, failing the test if the macro cancelled or paused. */
const applied = (result: ReturnType<typeof applyMacroOutput>) => {
  if (!("script" in result)) throw new Error("expected an applied result");
  return result;
};

describe("buildMacroInput", () => {
  it("passes media and dialog answers to the macro", () => {
    const input = JSON.parse(
      buildMacroInput(scriptWithLines(), [], {
        ...CONTEXT,
        videoSize: { width: 1920, height: 1080 },
        audio: { peaksPerSecond: 100, count: 500 },
        frameCount: 3,
        dialogs: [{ button: "Ok", results: { t: "x" } }],
      }),
    );

    expect(input).toMatchObject({
      video: { width: 1920, height: 1080 },
      audio: { peaks_per_second: 100, count: 500 },
      frame_count: 3,
      dialogs: [{ button: "Ok", results: { t: "x" } }],
    });
  });
});

describe("applyMacroOutput", () => {
  it("returns the dialog a macro is waiting on instead of a script", () => {
    const pending = {
      controls: [{ class: "edit", name: "t", value: "x" }],
      buttons: ["Ok", "Cancel"],
    };

    const result = applyMacroOutput(
      scriptWithLines(),
      JSON.stringify({ pending_dialog: pending, log: [] }),
    );

    expect(result).toEqual({ cancelled: false, pendingDialog: pending, log: [] });
  });

  it("keeps untouched lines as the same objects and reports no changes", () => {
    const script = scriptWithLines();
    const output = JSON.stringify({
      lines: echoLines(script),
      selected: [],
      log: [],
    });

    const result = applied(applyMacroOutput(script, output));

    expect(result.script.events[0]).toBe(script.events[0]);
    expect(result.summary).toEqual({
      changed: 0,
      added: 0,
      removed: 0,
      headerChanged: false,
    });
  });

  it("counts an edited line as changed and keeps its id", () => {
    const script = scriptWithLines();
    const lines = echoLines(script);
    lines.find((line) => line.id === script.events[0].id)!.start_time = 1500;

    const result = applied(
      applyMacroOutput(script, JSON.stringify({ lines, selected: [], log: [] })),
    );

    expect(result.script.events[0].id).toBe(script.events[0].id);
    expect(result.script.events[0].start).toBe(1500);
    expect(result.summary.changed).toBe(1);
  });

  it("gives a copied line a new id instead of reusing the original", () => {
    const script = scriptWithLines();
    const lines = echoLines(script);
    const original = lines.find((line) => line.id === script.events[0].id)!;
    lines.push({ ...original });

    const result = applied(
      applyMacroOutput(script, JSON.stringify({ lines, selected: [], log: [] })),
    );

    const ids = result.script.events.map((item) => item.id);
    expect(new Set(ids).size).toBe(3);
    expect(result.summary.added).toBe(1);
  });

  it("treats an empty Lua table as no lines and reports every line removed", () => {
    const script = scriptWithLines();

    const result = applied(
      applyMacroOutput(
        script,
        JSON.stringify({ lines: {}, selected: [], log: [] }),
      ),
    );

    expect(result.script.events).toEqual([]);
    expect(result.summary.removed).toBe(2);
  });

  it("returns cancelled with the log when the macro cancels", () => {
    const result = applyMacroOutput(
      scriptWithLines(),
      JSON.stringify({ cancelled: true, log: ["stopped early"] }),
    );

    expect(result).toEqual({ cancelled: true, log: ["stopped early"] });
  });
});
