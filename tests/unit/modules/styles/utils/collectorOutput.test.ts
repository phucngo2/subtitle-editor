import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { crc32 } from "node:zlib";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { save } from "@tauri-apps/plugin-dialog";
import { writeFile } from "@tauri-apps/plugin-fs";
import {
  downloadZip,
  folderDestination,
  linkSystemFont,
  writeCollectedFile,
  zipDestination,
} from "@/modules/styles/utils/collectorOutput";
import { createZip } from "@/modules/styles/utils/zip";

vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(),
  isTauri: vi.fn(() => false),
}));
vi.mock("@tauri-apps/plugin-dialog", () => ({ save: vi.fn(), open: vi.fn() }));
vi.mock("@tauri-apps/plugin-fs", () => ({ writeFile: vi.fn() }));

beforeEach(() => vi.clearAllMocks());
afterEach(() => vi.restoreAllMocks());

describe("createZip", () => {
  it("stores every file with its CRC and a matching central directory", () => {
    const data = new TextEncoder().encode("font bytes");
    const zip = createZip([
      { name: "a.ttf", bytes: data },
      { name: "é.otf", bytes: new Uint8Array() },
    ]);
    const view = new DataView(zip.buffer);
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    expect(view.getUint32(14, true)).toBe(crc32(data));
    expect([...zip.subarray(35, 35 + data.length)]).toEqual([...data]);
    const end = zip.length - 22;
    expect(view.getUint32(end, true)).toBe(0x06054b50);
    expect(view.getUint16(end + 10, true)).toBe(2);
    expect(view.getUint32(view.getUint32(end + 16, true), true)).toBe(
      0x02014b50,
    );
  });
});

describe("collector destinations", () => {
  it("switches between folder and zip paths", () => {
    expect(zipDestination("/out/")).toBe("/out/fonts.zip");
    expect(zipDestination("/out/mine.ZIP")).toBe("/out/mine.ZIP");
    expect(zipDestination("")).toBe("");
    expect(folderDestination("/out/mine.zip")).toBe("/out");
    expect(folderDestination("C:\\out")).toBe("C:\\out");
  });

  it("sends the path as an encoded header and maps the results", async () => {
    vi.mocked(invoke).mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const bytes = new Uint8Array([1]);
    await expect(writeCollectedFile("/ü/a.ttf", bytes)).resolves.toBe("copied");
    expect(invoke).toHaveBeenCalledWith("write_collected_file", bytes, {
      headers: { "x-path": "%2F%C3%BC%2Fa.ttf" },
    });
    await expect(linkSystemFont(1, "/out")).resolves.toBe("exists");
  });

  it("downloads the archive in a browser", async () => {
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
    URL.createObjectURL = vi.fn(() => "blob:fonts");
    URL.revokeObjectURL = vi.fn();
    await expect(downloadZip(new Uint8Array([1]))).resolves.toBe(true);
    expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe(
      "fonts.zip",
    );
  });

  it("asks where to save the archive in the mobile app", async () => {
    vi.mocked(isTauri).mockReturnValue(true);
    vi.mocked(save).mockResolvedValueOnce(null).mockResolvedValueOnce("/a.zip");
    const bytes = new Uint8Array([1]);
    await expect(downloadZip(bytes)).resolves.toBe(false);
    expect(writeFile).not.toHaveBeenCalled();
    await expect(downloadZip(bytes)).resolves.toBe(true);
    expect(writeFile).toHaveBeenCalledWith("/a.zip", bytes);
  });
});
