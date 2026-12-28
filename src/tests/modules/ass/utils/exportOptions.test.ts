import { describe, expect, it } from "vitest";
import {
  encodeAssText,
  exportFileName,
  joinExportPath,
} from "@/modules/ass/utils/exportOptions";

describe("encodeAssText", () => {
  it("writes CRLF line endings and a BOM when asked", () => {
    expect(encodeAssText("a\nb\r\nc", { bom: true, lineEnding: "crlf" })).toBe(
      "\uFEFFa\r\nb\r\nc",
    );
  });

  it("keeps LF and no BOM by default", () => {
    expect(encodeAssText("a\r\nb", { bom: false, lineEnding: "lf" })).toBe(
      "a\nb",
    );
  });
});

describe("exportFileName", () => {
  it("fills {video} with the video name without its extension", () => {
    expect(exportFileName("{video}.ass", "Episode 1.mkv")).toBe(
      "Episode 1.ass",
    );
  });

  it("falls back to subtitles when no video is open and removes illegal characters", () => {
    expect(exportFileName("{video}", null)).toBe("subtitles.ass");
    expect(exportFileName("a/b:c", null)).toBe("a_b_c.ass");
  });
});

describe("joinExportPath", () => {
  it("uses the separator the folder already uses", () => {
    expect(joinExportPath("C:\\Subs", "a.ass")).toBe("C:\\Subs\\a.ass");
    expect(joinExportPath("/Users/me/subs/", "a.ass")).toBe(
      "/Users/me/subs/a.ass",
    );
    expect(joinExportPath("", "a.ass")).toBe("a.ass");
  });
});
