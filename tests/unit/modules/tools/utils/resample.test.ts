import { describe, expect, it } from "vitest";
import {
  resampleScript,
  type ResampleOptions,
} from "@/modules/tools/utils/resample";
import type { AssScript, SubtitleItem } from "@/modules/ass/utils/types";

const NO_OFFSETS = { left: 0, right: 0, top: 0, bottom: 0 };
const SOURCE = { x: 1920, y: 1080 };

const event = (
  text: string,
  extra: Partial<SubtitleItem> = {},
): SubtitleItem => ({
  id: "1",
  layer: 0,
  start: 0,
  end: 1000,
  style: "Default",
  name: "",
  marginL: 10,
  marginR: 20,
  marginV: 30,
  effect: "",
  text,
  comment: false,
  ...extra,
});

const script = (events: SubtitleItem[], source = SOURCE): AssScript => ({
  info: { PlayResX: String(source.x), PlayResY: String(source.y) },
  styleFormat: [],
  styles: [
    {
      Name: "Default",
      Fontsize: "60",
      Outline: "4",
      Shadow: "2",
      Spacing: "1",
      MarginL: "10",
      MarginR: "10",
      MarginV: "20",
    },
  ],
  events,
});

const options = (
  target: { x: number; y: number },
  extra: Partial<ResampleOptions> = {},
): ResampleOptions => ({
  source: SOURCE,
  target,
  mode: "stretch",
  manualOffsets: NO_OFFSETS,
  ...extra,
});

describe("resampleScript", () => {
  it("stretches size, position, and margins by the axis ratios", () => {
    const text =
      "{\\pos(100,200)\\fs40\\fsp4\\bord3\\xbord3\\clip(10,20,30,40)\\fscx150}Hi";
    const out = resampleScript(
      script([event(text)]),
      options({ x: 3840, y: 2160 }),
    );
    expect(out.info.PlayResX).toBe("3840");
    expect(out.events[0]).toMatchObject({
      marginL: 20,
      marginR: 40,
      marginV: 60,
    });
    expect(out.events[0].text).toBe(
      "{\\pos(200,400)\\fs80\\fsp8\\bord6\\xbord6\\clip(20,40,60,80)\\fscx150}Hi",
    );
  });

  it("scales the style by the Y ratio for size and the X ratio for spacing", () => {
    const out = resampleScript(script([]), options({ x: 960, y: 1080 }));
    expect(out.styles[0]).toMatchObject({
      Fontsize: "60",
      Spacing: "0.5",
      MarginL: "5",
      MarginR: "5",
      MarginV: "20",
    });
  });

  it("scales move coordinates but keeps its timing arguments", () => {
    const out = resampleScript(
      script([event("{\\move(0,0,100,50,10,500)}x")]),
      options({ x: 3840, y: 2160 }),
    );
    expect(out.events[0].text).toBe("{\\move(0,0,200,100,10,500)}x");
  });

  it("leaves a drawing clip and an iclip unchanged", () => {
    const text = "{\\clip(m 0 0 l 10 10)\\iclip(1,2,3,4)}x";
    const out = resampleScript(
      script([event(text)]),
      options({ x: 3840, y: 2160 }),
    );
    expect(out.events[0].text).toBe(text);
  });

  it("adds borders by centring the frame on the smaller ratio", () => {
    const src = script([event("{\\pos(100,200)}Hi")], { x: 640, y: 480 });
    const out = resampleScript(
      src,
      options(
        { x: 1280, y: 720 },
        { source: { x: 640, y: 480 }, mode: "addBorders" },
      ),
    );
    // Scale 1.5, so x = 100 * 1.5 + 160 and y = 200 * 1.5 + 0.
    expect(out.events[0].text).toBe("{\\pos(310,300)}Hi");
    expect(out.styles[0]).toMatchObject({ Fontsize: "90", MarginL: "175" });
  });

  it("removes borders by cropping, and clamps margins at zero", () => {
    const src = script([event("{\\pos(100,200)}Hi")], { x: 640, y: 480 });
    const out = resampleScript(
      src,
      options(
        { x: 1280, y: 720 },
        { source: { x: 640, y: 480 }, mode: "removeBorders" },
      ),
    );
    // Scale 2, so y = 200 * 2 - 120.
    expect(out.events[0].text).toBe("{\\pos(200,280)}Hi");
    expect(out.styles[0].MarginV).toBe("0");
  });

  it("applies manual offsets after stretching and keeps zero event margins", () => {
    const out = resampleScript(
      script([event("{\\pos(100,200)}Hi", { marginL: 0 })]),
      options(SOURCE, {
        mode: "manual",
        manualOffsets: { left: 10, right: 10, top: 5, bottom: 5 },
      }),
    );
    expect(out.events[0].text).toBe("{\\pos(110,205)}Hi");
    expect(out.events[0].marginL).toBe(0);
    expect(out.styles[0]).toMatchObject({ MarginL: "20", MarginV: "25" });
  });
});
