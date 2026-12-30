import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clearFileTarget,
  loadFileTarget,
  storeFileTarget,
  targetName,
} from "@/modules/ass/utils/fileTargetStorage";

type FakeOptions = { openError?: boolean; abortTransaction?: boolean };

/** A minimal IndexedDB stand-in: requests run immediately and transactions finish on a timer. */
const createFakeIndexedDB = (options: FakeOptions = {}) => {
  const records = new Map<string, unknown>();
  const open = vi.fn(() => {
    const request: Record<string, unknown> = { result: undefined, error: null };
    setTimeout(() => {
      if (options.openError) {
        request.error = new Error("blocked");
        (request.onerror as () => void)?.();
        return;
      }
      const db = {
        createObjectStore: () => {},
        close: vi.fn(),
        transaction: () => {
          const transaction: Record<string, unknown> = {
            error: null,
            oncomplete: null,
            onerror: null,
            onabort: null,
            objectStore: () => ({
              get: (key: string) => ({ result: records.get(key) }),
              put: (value: unknown, key: string) => {
                records.set(key, value);
                return { result: key };
              },
              delete: (key: string) => {
                records.delete(key);
                return { result: undefined };
              },
            }),
          };
          setTimeout(() => {
            if (options.abortTransaction) {
              transaction.error = new Error("aborted");
              (transaction.onabort as () => void)?.();
            } else {
              (transaction.oncomplete as () => void)?.();
            }
          });
          return transaction;
        },
      };
      request.result = db;
      (request.onupgradeneeded as () => void)?.();
      (request.onsuccess as () => void)?.();
    });
    return request;
  });
  return { indexedDB: { open }, records };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fileTargetStorage", () => {
  it("round-trips a stored target and clears it", async () => {
    const fake = createFakeIndexedDB();
    vi.stubGlobal("indexedDB", fake.indexedDB);

    await storeFileTarget({ kind: "path", path: "/work/a.ass" });
    expect(await loadFileTarget()).toEqual({
      kind: "path",
      path: "/work/a.ass",
    });

    await clearFileTarget();
    expect(await loadFileTarget()).toBeNull();
  });

  it("returns null instead of throwing when the database cannot open", async () => {
    vi.stubGlobal(
      "indexedDB",
      createFakeIndexedDB({ openError: true }).indexedDB,
    );

    await expect(loadFileTarget()).resolves.toBeNull();
    await expect(
      storeFileTarget({ kind: "path", path: "/a.ass" }),
    ).resolves.toBeUndefined();
    await expect(clearFileTarget()).resolves.toBeUndefined();
  });

  it("ignores a failed transaction on store and clear, and reports nothing on load", async () => {
    vi.stubGlobal(
      "indexedDB",
      createFakeIndexedDB({ abortTransaction: true }).indexedDB,
    );

    await expect(
      storeFileTarget({ kind: "path", path: "/a.ass" }),
    ).resolves.toBeUndefined();
    await expect(clearFileTarget()).resolves.toBeUndefined();
    await expect(loadFileTarget()).resolves.toBeNull();
  });

  it("treats a missing IndexedDB as no stored target", async () => {
    vi.stubGlobal("indexedDB", undefined);
    await expect(loadFileTarget()).resolves.toBeNull();
  });
});

describe("targetName", () => {
  it("uses the file name of a handle", () => {
    expect(
      targetName({
        kind: "handle",
        handle: { name: "lyrics.ass" } as FileSystemFileHandle,
      }),
    ).toBe("lyrics.ass");
  });

  it("takes the last segment of a Windows or Unix path and decodes it", () => {
    expect(targetName({ kind: "path", path: "C:\\Subs\\My%20Show.ass" })).toBe(
      "My Show.ass",
    );
    expect(targetName({ kind: "path", path: "/home/me/ep1.ass" })).toBe(
      "ep1.ass",
    );
  });

  it("keeps a segment whose percent-encoding is invalid", () => {
    expect(targetName({ kind: "path", path: "/x/bad%E0.ass" })).toBe(
      "bad%E0.ass",
    );
  });
});
