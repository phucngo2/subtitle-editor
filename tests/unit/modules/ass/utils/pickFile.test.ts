import { afterEach, describe, expect, it, vi } from "vitest";
import { pickFile } from "@/modules/ass/utils/pickFile";

const openPicker = () => {
  const click = vi
    .spyOn(HTMLInputElement.prototype, "click")
    .mockImplementation(() => {});
  const result = pickFile(".ttf,.otf");
  const input = click.mock.contexts[0];
  if (!(input instanceof HTMLInputElement))
    throw new Error("File picker was not opened.");
  return { input, result };
};

afterEach(() => vi.restoreAllMocks());

describe("pickFile", () => {
  it("resolves with the chosen file", async () => {
    const { input, result } = openPicker();
    const file = new File(["font"], "font.ttf");
    Object.defineProperty(input, "files", { value: [file] });
    input.dispatchEvent(new Event("change"));
    await expect(result).resolves.toBe(file);
  });

  it("resolves with null when the picker is cancelled without a change event", async () => {
    const { input, result } = openPicker();
    input.dispatchEvent(new Event("cancel"));
    await expect(result).resolves.toBeNull();
  });

  it("resolves with null when change contains no selected file", async () => {
    const { input, result } = openPicker();
    input.dispatchEvent(new Event("change"));
    await expect(result).resolves.toBeNull();
  });
});
