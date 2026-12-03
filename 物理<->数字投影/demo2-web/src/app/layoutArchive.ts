const DB_NAME = 'demo2-layout-workspace';
const LEGACY_STORE = 'drafts';
const LAYOUT_STORE = 'layouts';
const INDEX_STORE = 'layoutIndex';
const VERSION_STORE = 'layoutVersions';
const ADOPTION_STORE = 'layoutAdoptions';
const SELECTED_KEY = 'demo2.layoutArchive.selected.v1';

export type ArchiveDraft = {
  documentId?: string;
  archiveName?: string;
  fileName: string;
  pdfPage?: number;
  pdfPageCount?: number;
  regions?: unknown[];
  objectPoints?: unknown[];
  lines?: unknown[];
  savedAt: string;
};

export type LayoutArchiveEntry = {
  documentId: string;
  name: string;
  fileName: string;
  pageCount: number;
  currentPage: number;
  objectCount: number;
  updatedAt: string;
};

export type LayoutArchiveVersion<T> = {
  id: string;
  documentId: string;
  version: number;
  label: string;
  savedAt: string;
  pageNumber: number;
  pages: Record<number, T>;
};

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 3);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(LEGACY_STORE)) db.createObjectStore(LEGACY_STORE);
      if (!db.objectStoreNames.contains(LAYOUT_STORE)) db.createObjectStore(LAYOUT_STORE);
      if (!db.objectStoreNames.contains(INDEX_STORE)) db.createObjectStore(INDEX_STORE);
      if (!db.objectStoreNames.contains(VERSION_STORE)) db.createObjectStore(VERSION_STORE);
      if (!db.objectStoreNames.contains(ADOPTION_STORE)) db.createObjectStore(ADOPTION_STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Layout 档案库升级被其他浏览器标签占用；请关闭旧标签后刷新'));
  });
}

async function getValue<T>(storeName: string, key: IDBValidKey): Promise<T | null> {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction(storeName, 'readonly').objectStore(storeName).get(key);
      request.onsuccess = () => resolve((request.result as T | undefined) ?? null);
      request.onerror = () => reject(request.error);
    });
  } finally { db.close(); }
}

async function getAll<T>(storeName: string): Promise<T[]> {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction(storeName, 'readonly').objectStore(storeName).getAll();
      request.onsuccess = () => resolve((request.result as T[]) ?? []);
      request.onerror = () => reject(request.error);
    });
  } finally { db.close(); }
}

export const selectedArchiveId = () => {
  try { return window.localStorage.getItem(SELECTED_KEY); } catch { return null; }
};

export const selectArchiveId = (documentId: string) => {
  try { window.localStorage.setItem(SELECTED_KEY, documentId); } catch { /* Archive remains usable in this tab. */ }
};

export function archiveSummary(draft: ArchiveDraft): LayoutArchiveEntry {
  if (!draft.documentId) throw new Error('Layout 缺少档案 ID');
  return {
    documentId: draft.documentId,
    name: draft.archiveName?.trim() || draft.fileName,
    fileName: draft.fileName,
    pageCount: draft.pdfPageCount ?? 1,
    currentPage: draft.pdfPage ?? 1,
    objectCount: (draft.regions?.length ?? 0) + (draft.objectPoints?.length ?? 0) + (draft.lines?.length ?? 0),
    updatedAt: draft.savedAt,
  };
}

export async function readLegacyLayout<T extends ArchiveDraft>(): Promise<T | null> {
  return getValue<T>(LEGACY_STORE, 'current');
}

export async function readArchiveLayout<T extends ArchiveDraft>(documentId: string): Promise<T | null> {
  return getValue<T>(LAYOUT_STORE, documentId);
}

export async function listArchiveLayouts(): Promise<LayoutArchiveEntry[]> {
  const entries = await getAll<LayoutArchiveEntry>(INDEX_STORE);
  return entries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function saveArchiveLayout<T extends ArchiveDraft>(draft: T): Promise<LayoutArchiveEntry> {
  const entry = archiveSummary(draft);
  const db = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction([LAYOUT_STORE, INDEX_STORE], 'readwrite');
      transaction.objectStore(LAYOUT_STORE).put(draft, entry.documentId);
      transaction.objectStore(INDEX_STORE).put(entry, entry.documentId);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error ?? new Error('档案保存已中止'));
    });
    return entry;
  } finally { db.close(); }
}

export async function listArchiveVersions<T>(documentId: string): Promise<LayoutArchiveVersion<T>[]> {
  const versions = await getAll<LayoutArchiveVersion<T>>(VERSION_STORE);
  return versions.filter((version) => version.documentId === documentId).sort((a, b) => b.version - a.version);
}

export async function saveArchiveVersion<T>(version: LayoutArchiveVersion<T>): Promise<void> {
  const db = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(VERSION_STORE, 'readwrite');
      transaction.objectStore(VERSION_STORE).add(version, version.id);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error ?? new Error('版本保存已中止'));
    });
  } finally { db.close(); }
}

export async function listArchiveAdoptions<T extends { documentId: string; revision: number }>(documentId: string): Promise<T[]> {
  const revisions = await getAll<T>(ADOPTION_STORE);
  return revisions.filter((item) => item.documentId === documentId).sort((a, b) => b.revision - a.revision);
}

export async function saveArchiveAdoption<T extends { id: string }>(revision: T): Promise<void> {
  const db = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(ADOPTION_STORE, 'readwrite');
      transaction.objectStore(ADOPTION_STORE).add(revision, revision.id);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error ?? new Error('采纳版本保存已中止'));
    });
  } finally { db.close(); }
}
