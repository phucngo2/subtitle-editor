import { afterEach, describe, expect, it, vi } from "vitest";
import {
  parseTimecodes,
  frameTimesFromSeconds,
} from "@/modules/media/utils/frameTimes";
import {
  keyframeTimesFromSeconds,
  parseKeyframes,
} from "@/modules/media/utils/keyframes";
import {
  clearDecodedAudioCache,
  decodeMonoSamples,
} from "@/modules/media/utils/media";

describe("parseTimecodes with empty or corrupt input", () => {
  it("returns no times for empty text", () => {
    expect(parseTimecodes("")).toEqual({ times: [], skipped: 0 });
  });

  it("returns no times for a header-only file", () => {
    expect(parseTimecodes("# timecode format v2\n\n")).toEqual({
      times: [],
      skipped: 0,
    });
  });

  it("skips garbage, negative and non-finite lines and keeps valid times", () => {
    const text = ["0", "abc", "-5", "NaN", "Infinity", "40", "1e2x"].join("\n");
    expect(parseTimecodes(text)).toEqual({ times: [0, 40], skipped: 5 });
  });

  it("does not throw on binary-like content", () => {
    const text = "\u0000\u0001\u0002\n\uFFFD\uFFFD\n";
    expect(() => parseTimecodes(text)).not.toThrow();
    expect(parseTimecodes(text).times).toEqual([]);
  });
});

describe("parseKeyframes with empty or corrupt input", () => {
  it("returns no times for empty text", () => {
    expect(parseKeyframes("", 25)).toEqual({ times: [], skipped: 0 });
  });

  it("rejects non-integer, negative and non-numeric frame numbers", () => {
    const text = ["10", "1.5", "-1", "frame", "", "20"].join("\n");
    expect(parseKeyframes(text, 25)).toEqual({
      times: [400, 800],
      skipped: 3,
    });
  });
});

describe("frame time conversions with corrupt values", () => {
  it("removes duplicates from seconds input", () => {
    expect(frameTimesFromSeconds([1, 1, 0.5])).toEqual([500, 1000]);
  });

  it("rounds keyframe seconds to whole milliseconds", () => {
    expect(keyframeTimesFromSeconds([0.0004, 0.0006])).toEqual([0, 1]);
  });

  it("returns an empty list for empty input", () => {
    expect(frameTimesFromSeconds([])).toEqual([]);
    expect(keyframeTimesFromSeconds([])).toEqual([]);
  });
});

describe("decodeMonoSamples with corrupt media", () => {
  afterEach(() => {
    clearDecodedAudioCache();
    vi.unstubAllGlobals();
  });

  it("rejects an empty file and does not leave a usable cached result", async () => {
    const decodeAudioData = vi
      .fn()
      .mockRejectedValue(new DOMException("bad", "EncodingError"));
    class FakeContext {
      decodeAudioData = decodeAudioData;
      close = vi.fn().mockResolvedValue(undefined);
    }
    vi.stubGlobal("AudioContext", FakeContext);

    const file = new File([], "empty.mp4");
    await expect(decodeMonoSamples(file)).rejects.toThrow();

    // A failed decode is not cached, so a retry with the same File decodes again.
    await expect(decodeMonoSamples(file)).rejects.toThrow();
    expect(decodeAudioData).toHaveBeenCalledTimes(2);
  });
});
