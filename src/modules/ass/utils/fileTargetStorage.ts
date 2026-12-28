/**
 * The `.ass` file that Save writes to. Browsers store a file handle, and Tauri stores a path.
 * Both survive a reload because they are kept in IndexedDB.
 */
export type AssFileTarget =
  | { kind: "handle"; handle: FileSystemFileHandle }
  | { kind: "path"; path: string };

const DB_NAME = "subtitle-editor";
const STORE_NAME = "files";
const TARGET_KEY = "assFile";

const openDatabase = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore(STORE_NAME);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const runRequest = async <T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
) => {
  const db = await openDatabase();
  return new Promise<T>((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, mode);
    const request = operation(transaction.objectStore(STORE_NAME));
    transaction.oncomplete = () => {
      db.close();
      resolve(request.result);
    };
    transaction.onerror = () => {
      db.close();
      reject(transaction.error);
    };
    transaction.onabort = () => {
      db.close();
      reject(transaction.error);
    };
  });
};

/** Returns the stored target, or null when none is stored or IndexedDB is unavailable. */
export const loadFileTarget = async (): Promise<AssFileTarget | null> => {
  try {
    return (
      (await runRequest<AssFileTarget | undefined>("readonly", (store) =>
        store.get(TARGET_KEY),
      )) ?? null
    );
  } catch {
    return null;
  }
};

export const storeFileTarget = async (target: AssFileTarget): Promise<void> => {
  try {
    await runRequest("readwrite", (store) => store.put(target, TARGET_KEY));
  } catch {
    // The link still works for this session, so a failed store only means the link is not kept after reload.
  }
};

export const clearFileTarget = async (): Promise<void> => {
  try {
    await runRequest("readwrite", (store) => store.delete(TARGET_KEY));
  } catch {
    // Nothing else depends on the stored link, so a failed delete is ignored.
  }
};

/** Display name: the file name for a handle, or the last path segment for a native path. */
export const targetName = (target: AssFileTarget): string => {
  if (target.kind === "handle") return target.handle.name;
  const segment = target.path.split(/[\\/]/).pop() ?? target.path;
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
};
