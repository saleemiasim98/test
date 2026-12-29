// Il magazzino delle voci scaricate, e come ci arrivano: un file alla volta, con l'impronta controllata.
export type VoiceFile = { id: string; name: string; size: number; sha: string; from: string[] };
// ---- magazzino, separato dalle partite: cancellare i propri dati non butta le voci
let dbp: Promise<IDBDatabase | null> | null = null;
const open = () => (dbp ??= new Promise((ok) => {
  try {
    const r = indexedDB.open('secondo-voci', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('f');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ok(null);
  } catch { ok(null); }
}));
export async function store<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  const db = await open();
  if (!db) return undefined;
  return new Promise((ok) => {
    const t = db.transaction('f', mode), r = f(t.objectStore('f'));
    t.oncomplete = () => ok(r.result);
    t.onerror = t.onabort = () => ok(undefined);
  });
}
export const key = (f: VoiceFile) => f.sha.slice(0, 16);
export async function check(f: VoiceFile, b: BufferSource & { byteLength: number }) {
  if (b.byteLength !== f.size) throw new Error('un file è incompleto');
  if (!globalThis.crypto?.subtle) return;
  const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map((x) => x.toString(16).padStart(2, '0')).join('');
  if (h !== f.sha) throw new Error('un file è arrivato rovinato');
}

async function fetchOne(f: VoiceFile, url: string, tick: (n: number) => void, signal: AbortSignal): Promise<ArrayBuffer> {
  const r = await fetch(url, { signal });
  if (!r.ok || !r.body) throw new Error(`il server ha risposto ${r.status}`);
  const out = new Uint8Array(f.size), rd = r.body.getReader();
  let at = 0;
  try {
    for (;;) {
      const { done, value } = await rd.read();
      if (done) break;
      if (at + value.length > f.size) throw new Error('un file è diverso dal previsto');
      out.set(value, at);
      at += value.length;
      tick(value.length);
    }
    await check(f, out.subarray(0, at));
  } catch (e) { tick(-at); throw e; }
  return out.buffer;
}
/** Prova ogni indirizzo in ordine: se uno non risponde si passa al successivo. */
export async function grab(f: VoiceFile, tick: (n: number) => void, signal: AbortSignal): Promise<ArrayBuffer> {
  let err: unknown;
  for (const u of f.from) {
    try { return await fetchOne(f, u, tick, signal); } catch (e) { if (signal.aborted) throw e; err = e; }
  }
  throw err;
}

