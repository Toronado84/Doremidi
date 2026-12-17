// IndexedDB storage with versioned migrations, plus whole-app JSON export/import.
import { openDB, type IDBPDatabase } from 'idb';
import { DEFAULT_SETTINGS, normaliseSettings, type Settings } from '../core/settings.ts';

export const DB_NAME = 'second-ear';
export const STORES = [
  'sessions', 'takes', 'mastery', 'errors', 'bridgeCards', 'settings', 'coachLog', 'plans',
  'lessons', 'sets', 'nodes', 'links', 'songs', 'phrases', 'audioRefs', 'monthlyTakes',
] as const;
export type StoreName = (typeof STORES)[number];
/** Never leave the phone: not exported, not replaced by an import (Amendment 3: audio stays here). */
export const LOCAL_ONLY: readonly StoreName[] = ['audioRefs'];
export const EXPORTED = STORES.filter((s) => !LOCAL_ONLY.includes(s));

/**
 * Migrations run in order. Never edit a shipped migration: add a new one.
 * Index n upgrades the database from version n to n + 1.
 */
const MIGRATIONS: ((db: IDBPDatabase) => void)[] = [
  // v1: all stores from the brief, created up front so later stages only add indexes.
  (db) => {
    db.createObjectStore('sessions', { keyPath: 'id' }).createIndex('date', 'date');
    db.createObjectStore('takes', { keyPath: 'id' }).createIndex('sessionId', 'sessionId');
    db.createObjectStore('mastery', { keyPath: 'id' }); // id = `${skill}|${key}`
    db.createObjectStore('errors', { keyPath: 'tag' });
    db.createObjectStore('bridgeCards', { keyPath: 'id' });
    db.createObjectStore('settings'); // key 'app'
    db.createObjectStore('coachLog', { keyPath: 'id' });
    db.createObjectStore('plans', { keyPath: 'id' });
  },
  // v2 (Stage 3, Amendment 3): one material graph. Mastery rows stay where they
  // are and act as the skill nodes; these stores hold everything else.
  (db) => {
    db.createObjectStore('lessons', { keyPath: 'id' });
    db.createObjectStore('sets', { keyPath: 'weekOf' });
    db.createObjectStore('nodes', { keyPath: 'id' }).createIndex('kind', 'kind');
    const links = db.createObjectStore('links', { keyPath: 'id' });
    links.createIndex('from', 'from');
    links.createIndex('to', 'to');
    db.createObjectStore('songs', { keyPath: 'id' });
    db.createObjectStore('phrases', { keyPath: 'id' }).createIndex('songId', 'songId');
    db.createObjectStore('audioRefs', { keyPath: 'id' });
    db.createObjectStore('monthlyTakes', { keyPath: 'id' });
  },
];
export const DB_VERSION = MIGRATIONS.length;

let dbp: Promise<IDBPDatabase> | null = null;
export function db(): Promise<IDBPDatabase> {
  dbp ??= openDB(DB_NAME, DB_VERSION, {
    upgrade(database, oldVersion) {
      for (let v = oldVersion; v < MIGRATIONS.length; v++) MIGRATIONS[v](database);
    },
  });
  return dbp;
}

export async function loadSettings(): Promise<Settings> {
  try {
    return normaliseSettings(await (await db()).get('settings', 'app'));
  } catch {
    return structuredClone(DEFAULT_SETTINGS);
  }
}

export async function saveSettings(s: Settings): Promise<void> {
  await (await db()).put('settings', s, 'app');
}

export interface ExportFile {
  app: 'SECOND EAR';
  format: 1;
  dbVersion: number;
  exportedAt: string;
  stores: Partial<Record<StoreName, { key?: IDBValidKey; value: unknown }[]>>;
}

export async function exportAll(): Promise<ExportFile> {
  const d = await db();
  const stores = {} as ExportFile['stores'];
  for (const name of EXPORTED) {
    const tx = d.transaction(name);
    const rows: { key?: IDBValidKey; value: unknown }[] = [];
    let cursor = await tx.store.openCursor();
    while (cursor) {
      // Out-of-line keys (settings) need the key kept; in-line keys live in the value.
      rows.push(tx.store.keyPath ? { value: cursor.value } : { key: cursor.key, value: cursor.value });
      cursor = await cursor.continue();
    }
    stores[name] = rows;
  }
  return { app: 'SECOND EAR', format: 1, dbVersion: DB_VERSION, exportedAt: new Date().toISOString(), stores };
}

/** Throws with a plain-language message if the file is not a SECOND EAR export. */
export function validateExport(raw: unknown): ExportFile {
  if (!raw || typeof raw !== 'object') throw new Error('This file is not JSON from SECOND EAR.');
  const f = raw as Partial<ExportFile>;
  if (f.app !== 'SECOND EAR' || f.format !== 1) throw new Error('This file was not exported by SECOND EAR.');
  if (typeof f.dbVersion !== 'number' || f.dbVersion > DB_VERSION)
    throw new Error('This file comes from a newer version of the app. Update this phone first.');
  if (!f.stores || typeof f.stores !== 'object') throw new Error('The file has no data in it.');
  for (const [name, rows] of Object.entries(f.stores)) {
    if (!(EXPORTED as readonly string[]).includes(name)) throw new Error(`Unknown section "${name}" in the file.`);
    if (!Array.isArray(rows)) throw new Error(`Section "${name}" is damaged.`);
  }
  return f as ExportFile;
}

/** Replace everything on this phone with the file's contents, in one transaction. */
// Device choices belong to the phone, not the progress: keep this phone's own.
export async function importAll(file: ExportFile): Promise<void> {
  const here = await loadSettings();
  const d = await db();
  const tx = d.transaction([...EXPORTED], 'readwrite');
  for (const name of EXPORTED) {
    const store = tx.objectStore(name);
    await store.clear();
    for (const row of file.stores[name] ?? []) {
      const value =
        name === 'settings'
          ? {
              ...normaliseSettings(row.value),
              midiInputId: here.midiInputId,
              midiInputName: here.midiInputName ?? normaliseSettings(row.value).midiInputName,
              audioInputId: here.audioInputId,
              audioInputLabel: here.audioInputLabel,
            }
          : row.value;
      if (store.keyPath) await store.put(value);
      else await store.put(value, row.key);
    }
  }
  await tx.done;
}
