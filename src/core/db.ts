// Memoria locale (IndexedDB). Tutto resta nel browser di chi usa il programma.
import type { Analysis, Game } from './game';

export type Card = { id: string; box: number; due: number; seen: number; ok: number };
export type EyeRun = { at: number; found: number; total: number; wrong: number; secs: number };
type Stores = { games: Game; analyses: Analysis; cards: Card; eye: EyeRun };
type Name = keyof Stores;
const KEY: Record<Name, string> = { games: 'id', analyses: 'id', cards: 'id', eye: 'at' };

let dbp: Promise<IDBDatabase | null> | null = null;
function open() {
  dbp ??= new Promise((ok) => {
    try {
      const r = indexedDB.open('secondo', 1);
      r.onupgradeneeded = () => (Object.keys(KEY) as Name[]).forEach((n) => r.result.createObjectStore(n, { keyPath: KEY[n] }));
      r.onsuccess = () => ok(r.result);
      r.onerror = () => ok(null); // navigazione privata: si lavora solo in memoria
    } catch {
      ok(null);
    }
  });
  return dbp;
}
export async function all<N extends Name>(n: N): Promise<Stores[N][]> {
  const db = await open();
  if (!db) return [];
  return new Promise((ok) => {
    const r = db.transaction(n).objectStore(n).getAll();
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ok([]);
  });
}
export async function put<N extends Name>(n: N, items: Stores[N][]) {
  const db = await open();
  if (!db || !items.length) return;
  await new Promise<void>((ok) => {
    const t = db.transaction(n, 'readwrite');
    items.forEach((x) => t.objectStore(n).put(x));
    t.oncomplete = () => ok();
    t.onerror = t.onabort = () => ok();
  });
}
export async function wipe() {
  const db = await open();
  if (!db) return;
  const t = db.transaction(Object.keys(KEY), 'readwrite');
  Object.keys(KEY).forEach((n) => t.objectStore(n).clear());
  await new Promise((ok) => (t.oncomplete = ok));
}
