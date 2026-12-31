import { beforeEach, describe, expect, it, vi } from "vitest";
import { invoke } from "@tauri-apps/api/core";
import {
  readSystemFont,
  scanSystemFonts,
} from "@/modules/styles/utils/systemFonts";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));

describe("desktop font commands", () => {
  beforeEach(() => vi.clearAllMocks());

  it("returns scanned font metadata", async () => {
    const fonts = [{ id: 0, fileName: "Arial.ttf", families: ["Arial"] }];
    vi.mocked(invoke).mockResolvedValue(fonts);
    expect(await scanSystemFonts()).toEqual(fonts);
    expect(invoke).toHaveBeenCalledWith("scan_system_fonts");
  });

  it("reads raw font bytes using the scanner ID", async () => {
    vi.mocked(invoke).mockResolvedValue(Uint8Array.of(1, 2, 3).buffer);
    expect(await readSystemFont(7)).toEqual(Uint8Array.of(1, 2, 3));
    expect(invoke).toHaveBeenCalledWith("read_system_font", { id: 7 });
  });

  it("propagates native failures to the caller", async () => {
    vi.mocked(invoke).mockRejectedValue(new Error("Font not found"));
    await expect(readSystemFont(7)).rejects.toThrow("Font not found");
  });
});
