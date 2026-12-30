import type { ProjectWorkspace } from '../../types/goldiee';
import { MemoryStorageAdapter } from './memoryAdapter';
import type { ProjectIndex, StorageAdapter } from './types';

const DB_NAME = 'goldiee_platform_v2';
const DB_VERSION = 1;
const STORE_META = 'meta';
const STORE_WORKSPACES = 'workspaces';
const STORE_SQLITE = 'sqlite_dbs';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_META)) db.createObjectStore(STORE_META);
      if (!db.objectStoreNames.contains(STORE_WORKSPACES)) db.createObjectStore(STORE_WORKSPACES);
      if (!db.objectStoreNames.contains(STORE_SQLITE)) db.createObjectStore(STORE_SQLITE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

function idbGet<T>(db: IDBDatabase, store: string, key: string): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readonly');
    const req = tx.objectStore(store).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error ?? new Error(`IndexedDB get failed on ${store}/${key}`));
  });
}

function idbPut<T>(db: IDBDatabase, store: string, key: string, value: T): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error(`IndexedDB put failed on ${store}/${key}`));
  });
}

function idbDelete(db: IDBDatabase, store: string, key: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error(`IndexedDB delete failed on ${store}/${key}`));
  });
}

export class IndexedDbStorageAdapter implements StorageAdapter {
  private fallback = new MemoryStorageAdapter();
  private dbPromise: Promise<IDBDatabase> | null = null;
  private useFallback = false;

  private async getDb(): Promise<IDBDatabase | null> {
    if (this.useFallback || typeof indexedDB === 'undefined') {
      this.useFallback = true;
      return null;
    }
    if (!this.dbPromise) {
      this.dbPromise = openDb().catch(() => {
        this.useFallback = true;
        throw new Error('IndexedDB unavailable');
      });
    }
    try {
      return await this.dbPromise;
    } catch {
      return null;
    }
  }

  async getProjectIndex(): Promise<ProjectIndex> {
    const db = await this.getDb();
    if (!db) return this.fallback.getProjectIndex();
    const res = await idbGet<ProjectIndex>(db, STORE_META, 'project_index');
    return res ?? { activeProjectId: null, projects: [] };
  }

  async saveProjectIndex(index: ProjectIndex): Promise<void> {
    const db = await this.getDb();
    if (!db) return this.fallback.saveProjectIndex(index);
    await idbPut(db, STORE_META, 'project_index', index);
  }

  async getWorkspace(projectId: string): Promise<ProjectWorkspace | null> {
    const db = await this.getDb();
    if (!db) return this.fallback.getWorkspace(projectId);
    const res = await idbGet<ProjectWorkspace>(db, STORE_WORKSPACES, projectId);
    return res ?? null;
  }

  async saveWorkspace(projectId: string, workspace: ProjectWorkspace): Promise<void> {
    const db = await this.getDb();
    if (!db) return this.fallback.saveWorkspace(projectId, workspace);
    await idbPut(db, STORE_WORKSPACES, projectId, workspace);
  }

  async getSqliteBytes(projectId: string): Promise<Uint8Array | null> {
    const db = await this.getDb();
    if (!db) return this.fallback.getSqliteBytes(projectId);
    const res = await idbGet<Uint8Array | ArrayBuffer>(db, STORE_SQLITE, projectId);
    if (!res) return null;
    return res instanceof Uint8Array ? res : new Uint8Array(res);
  }

  async saveSqliteBytes(projectId: string, bytes: Uint8Array): Promise<void> {
    const db = await this.getDb();
    if (!db) return this.fallback.saveSqliteBytes(projectId, bytes);
    // Copy to detached Uint8Array for structured clone safety
    await idbPut(db, STORE_SQLITE, projectId, new Uint8Array(bytes));
  }

  async deleteProject(projectId: string): Promise<void> {
    const db = await this.getDb();
    if (!db) return this.fallback.deleteProject(projectId);
    await idbDelete(db, STORE_WORKSPACES, projectId);
    await idbDelete(db, STORE_SQLITE, projectId);
    const idx = await this.getProjectIndex();
    idx.projects = idx.projects.filter((p) => p.id !== projectId);
    if (idx.activeProjectId === projectId) {
      idx.activeProjectId = idx.projects[0]?.id ?? null;
    }
    await this.saveProjectIndex(idx);
  }
}
