import type { PreparedPhoto } from "./photo";

/*
 * Uploaded photos, kept in this browser (IndexedDB). They never leave the device: localStorage is
 * too small for images and there is no storage bucket for them yet.
 */

const DB_NAME = "stocky-backgrounds";
const STORE = "photos";

export interface StoredPhoto extends PreparedPhoto {
  id: string;
  userId: string;
  createdAt: number;
  /** Mask of the foreground; null when the photo has none, missing until it has been looked for. */
  foreground?: Blob | null;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  dbPromise ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE, { keyPath: "id" }).createIndex("userId", "userId");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch((error) => {
    dbPromise = null; // Let the next call try again.
    throw error;
  });
  return dbPromise;
}

async function run<T>(mode: IDBTransactionMode, action: (_store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const request = action(tx.objectStore(STORE));
    // Wait for the transaction, not the request: a full disk only shows up on commit.
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function savePhoto(userId: string, photo: PreparedPhoto): Promise<StoredPhoto> {
  const stored: StoredPhoto = { ...photo, id: crypto.randomUUID(), userId, createdAt: Date.now() };
  await run("readwrite", (s) => s.put(stored));
  return stored;
}

export const readPhoto = (id: string) => run<StoredPhoto | undefined>("readonly", (s) => s.get(id));

export async function listPhotos(userId: string): Promise<StoredPhoto[]> {
  const photos = await run<StoredPhoto[]>("readonly", (s) => s.index("userId").getAll(userId));
  return photos.sort((a, b) => b.createdAt - a.createdAt);
}

/** Keeps the foreground found for a photo, unless the photo was deleted in the meantime. */
export async function saveForeground(id: string, foreground: Blob | null) {
  const photo = await readPhoto(id);
  if (photo) await run("readwrite", (s) => s.put({ ...photo, foreground }));
}

export const removePhoto = (id: string) => run("readwrite", (s) => s.delete(id));
