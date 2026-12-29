// Le voci neurali: si scaricano una volta, restano nel browser e parlano senza connessione.
import { signal } from '@preact/signals';
import Synth from './worker?worker&inline';
import { delivery, sentences, CAST, type Line } from '../core/cast';
import Unpack from './unpack.worker?worker&inline';
import { FILES, ORT, TOTAL, type VoiceFile } from './files';

export type State = { s: 'none' } | { s: 'get'; got: number } | { s: 'open'; part: number } | { s: 'wake' } | { s: 'ready' } | { s: 'error'; why: string };
export const neural = signal<State>({ s: 'none' });
export { TOTAL };
export const RATE = 44100;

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
async function store<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  const db = await open();
  if (!db) return undefined;
  return new Promise((ok) => {
    const t = db.transaction('f', mode), r = f(t.objectStore('f'));
    t.oncomplete = () => ok(r.result);
    t.onerror = t.onabort = () => ok(undefined);
  });
}
const ALL = [...FILES, ORT];
const key = (f: VoiceFile) => f.sha.slice(0, 16);
async function check(f: VoiceFile, b: BufferSource & { byteLength: number }) {
  if (b.byteLength !== f.size) throw new Error('un file è incompleto');
  if (!globalThis.crypto?.subtle) return;
  const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map((x) => x.toString(16).padStart(2, '0')).join('');
  if (h !== f.sha) throw new Error('un file è arrivato rovinato');
}

let ctl: AbortController | null = null;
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
async function grab(f: VoiceFile, tick: (n: number) => void, signal: AbortSignal): Promise<ArrayBuffer> {
  let err: unknown;
  for (const u of f.from) {
    try { return await fetchOne(f, u, tick, signal); } catch (e) { if (signal.aborted) throw e; err = e; }
  }
  throw err;
}

/** Prende le voci (dal magazzino, o dalla rete se `net`) e le sveglia. I file già presi non si riscaricano. */
export async function wake(net: boolean) {
  if (!['none', 'error'].includes(neural.value.s)) return;
  const files: Record<string, ArrayBuffer> = {}, miss: typeof FILES = [];
  const have = new Set((await store('readonly', (s) => s.getAllKeys())) ?? []);
  if (!['none', 'error'].includes(neural.value.s)) return;
  if (!net && !ALL.every((f) => have.has(key(f)))) return;
  neural.value = { s: 'wake' };
  for (const f of ALL) {
    const b = have.has(key(f)) ? await store<ArrayBuffer>('readonly', (s) => s.get(key(f))) : undefined;
    if (b?.byteLength === f.size) files[f.id] = b;
    else miss.push(f);
  }
  if (miss.length && !net) return void (neural.value = { s: 'none' });
  if (miss.length) {
    const c = (ctl = new AbortController());
    let got = TOTAL - miss.reduce((n, f) => n + f.size, 0), shown = 0;
    neural.value = { s: 'get', got };
    try {
      navigator.storage?.persist?.().catch(() => {});
      for (const f of miss) {
        files[f.id] = await grab(f, (n) => { got += n; if (got - shown > 4e5) (shown = got), (neural.value = { s: 'get', got }); }, c.signal);
        await store('readwrite', (s) => s.put(files[f.id], key(f)));
      }
    } catch (e) {
      neural.value = c.signal.aborted ? { s: 'none' } : { s: 'error', why: navigator.onLine === false ? 'Sei senza connessione.' : `Non sono riuscito a scaricarle: ${e instanceof TypeError ? 'il server non risponde' : (e as Error).message}.` };
      return;
    }
    neural.value = { s: 'wake' };
  }
  try {
    files.wasm = await new Response(new Blob([files.wasm]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    start(files);
  } catch { neural.value = { s: 'error', why: 'Questo browser è troppo vecchio per le voci.' }; }
}
/** Piano B: l'archivio scaricato a mano. Poi si riparte da `wake`, che trova i file già al loro posto. */
export async function unpack(file: Blob) {
  if (!['none', 'error'].includes(neural.value.s)) return;
  neural.value = { s: 'open', part: 0 };
  const w = new Unpack();
  try {
    const files = await new Promise<Record<string, ArrayBuffer>>((ok, no) => {
      w.onmessage = ({ data: m }) => (m.files ? ok(m.files) : m.why ? no(new Error(m.why)) : void (neural.value = { s: 'open', part: m.part }));
      w.onerror = () => no(new Error('memoria insufficiente'));
      w.postMessage({ file, names: FILES.map((f) => f.name) });
    });
    for (const f of FILES) {
      if (!files[f.name]) throw new Error('non è l’archivio giusto');
      await check(f, files[f.name]);
      await store('readwrite', (s) => s.put(files[f.name], key(f)));
    }
  } catch (e) {
    neural.value = { s: 'error', why: `Quel file non va bene: ${(e as Error).message}.` };
    return;
  } finally { w.terminate(); }
  neural.value = { s: 'none' };
  await wake(true);
}
export const cancel = () => ctl?.abort();
export async function remove() {
  down();
  cache.clear();
  await store('readwrite', (s) => s.clear());
  neural.value = { s: 'none' };
}

// ---- officina
type Job = { k: string; id: number; text: string; sid: number; speed: number; urgent: boolean; done: (w: Float32Array<ArrayBuffer> | null) => void; p: Promise<Float32Array<ArrayBuffer> | null> };
type Slot = { w: Worker; now: Job | null; up: boolean; cut?: boolean };
let slots: Slot[] = [], seq = 0;
let todo: Job[] = [];
const cache = new Map<string, Float32Array<ArrayBuffer>>();
/** Butta giù tutto e risponde "niente" a chi aspettava. */
function down() {
  const old = [...todo, ...slots.flatMap((s) => (s.now ? [s.now] : []))];
  slots.forEach((s) => s.w.terminate());
  (slots = []), (todo = []);
  old.forEach((j) => j.done(null));
}
const crash = (why: string) => { down(); neural.value = { s: 'error', why }; };

function start(files: Record<string, ArrayBuffer>) {
  down();
  // un secondo sintetizzatore dimezza le attese, ma occupa memoria: solo dove ce n'è
  const twin = (navigator.hardwareConcurrency || 2) >= 8 && ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) >= 8;
  const copy = twin ? Object.fromEntries(Object.entries(files).map(([k, b]) => [k, b.slice(0)])) : null;
  add(files);
  if (copy) add(copy);
}
function add(files: Record<string, ArrayBuffer>) {
  const s: Slot = { w: new Synth(), now: null, up: false }, first = !slots.length;
  slots.push(s);
  // se cade il secondo si va avanti col primo
  const lost = () => {
    if (!slots.includes(s)) return;
    if (first || slots.length < 2) return crash('Le voci non partono in questo browser: forse manca memoria.');
    slots = slots.filter((x) => x !== s);
    if (s.now) todo.unshift(s.now);
    s.w.terminate();
    next();
  };
  s.w.onmessage = ({ data: m }) => {
    if (m.t === 'ready') return void ((s.up = true), (neural.value = { s: 'ready' }), next());
    if (m.id === -1) return lost();
    const j = s.now;
    s.now = null;
    s.cut = false;
    if (j) {
      if (m.w) {
        cache.set(j.k, m.w);
        if (cache.size > 90) cache.delete(cache.keys().next().value!);
      }
      // una frase preparata in anticipo e scavalcata torna in coda, se nel frattempo è diventata urgente
      if (m.t === 'none' && j.urgent) todo.unshift(j);
      else j.done(m.w ?? null);
    }
    next();
  };
  s.w.onerror = lost;
  s.w.postMessage({ t: 'load', files }, Object.values(files));
}
function next() {
  for (const s of slots) {
    if (!s.up || s.now || !todo.length) continue;
    const j = (s.now = todo.shift()!);
    s.w.postMessage({ t: 'say', id: j.id, text: j.text, sid: j.sid, speed: j.speed, urgent: j.urgent });
  }
}
function make(text: string, l: Pick<Line, 'by' | 'scene'>, rate: number, urgent: boolean): Promise<Float32Array<ArrayBuffer> | null> {
  const sid = CAST[l.by].sid, speed = +Math.max(delivery(l.by, l.scene, rate).speed, text.length < 32 ? 1 : 0.93).toFixed(2), k = `${sid}|${speed}|${text}`, hit = cache.get(k);
  if (hit) return Promise.resolve(hit);
  let j = slots.find((s) => s.now?.k === k)?.now ?? todo.find((x) => x.k === k);
  if (!j) {
    let done!: Job['done'];
    const p = new Promise<Float32Array<ArrayBuffer> | null>((ok) => (done = ok));
    j = { k, id: ++seq, text, sid, speed, urgent, done, p };
    todo.push(j);
  }
  if (urgent && !j.urgent) j.urgent = true;
  if (urgent && todo.includes(j)) {
    todo = [...todo.filter((x) => x.urgent), ...todo.filter((x) => !x.urgent)];
    // nessuno libero: si interrompe un lavoro che poteva aspettare
    if (slots.every((s) => s.now?.urgent !== undefined) && !slots.some((s) => s.cut)) {
      const s = slots.find((x) => x.now && !x.now.urgent);
      if (s) (s.cut = true), s.w.postMessage({ t: 'drop', id: s.now!.id });
    }
  }
  next();
  return j.p;
}
/** Le frasi di una battuta, da suonare in ordine. */
export const render = (l: Line, rate: number) => sentences(l.text).map((s) => make(s, l, rate, true));
/** Prepara in anticipo quello che probabilmente serve fra poco. Sostituisce i preparativi precedenti. */
export function warm(lines: Line[], rate: number) {
  if (neural.value.s !== 'ready') return;
  const old = todo.filter((j) => !j.urgent);
  todo = todo.filter((j) => j.urgent);
  old.forEach((j) => j.done(null));
  for (const l of lines) for (const s of sentences(l.text)) make(s, l, rate, false);
}
/** Chi parlava è stato interrotto: le frasi che aspettavano non servono più. */
export function forget() {
  const old = todo.filter((j) => j.urgent);
  todo = todo.filter((j) => !j.urgent);
  old.forEach((j) => j.done(null));
}
