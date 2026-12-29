// Le voci di ZONOS3-Mini (Zyphra, pesi Apache 2.0, codice MIT): girano sulla scheda video, dentro il browser.
// Il motore originale chiede i suoi file alla rete. Qui li chiede a noi: si scaricano una volta, si controllano e si tengono.
import { signal } from '@preact/signals';
import engine from '../../vendor/zonos/worker.js?raw';
import codec from '../../vendor/zonos/codec-worker.js?raw';
import type { Line } from '../core/cast';
import { blocks, request } from '../core/voices';
import { BASES } from './bases';
import { grab, key, store, type VoiceFile } from './shelf';

export type State = { s: 'none' } | { s: 'get'; got: number } | { s: 'wake' } | { s: 'ready' } | { s: 'error'; why: string };
export const RATE = 44100;
export const zonos = signal<State>({ s: 'none' });
const FROM = 'https://huggingface.co/Zyphra/ZONOS3-Mini/resolve/8843977b1f3340c2bd8d7082692809ad5189e33c/web/';
const FILES: VoiceFile[] = `backbone/manifest.json 33646 f814bd3f85cf039b99492f1fce92580adee9b879649bb18ee6d9c52411cd6362
zac/manifest.json 36774 67e7fcb7a89a216f1866cc96c5a308ef474fc6168862ca856ef51ea59fcab0ff
laci/zonos3_mini_heads_it.json 7557 bd1ab97819057fd0b7c1cb6577a646118b42e1ba7568dff4ee379e925a74e2e7
companions/steer.gguf 204960 6e8e3f86e89a09801ce083b9286f43263ec696acfaff72e25aca537aa9efa90c
backbone/shard-000.bin 101007360 90a46772c8b081ad5df4ce63a48d2ef16630fab8e96f547093603bc860b1dc30
backbone/shard-001.bin 65155584 c0516d4e20f421ee92b4ec87449f48d89ad266f39408e36ba1aca572e64a8c69
backbone/shard-002.bin 54345984 9eed55b5cf23af6b88c73cd485b6bbf1fdffbbb51212511149717a858bfd35cc
backbone/shard-003.bin 64696832 36847259c95af1398459616cb27ce51978e1e9993eccb675d253d91124fb98ee
backbone/shard-004.bin 67090688 cd3c788c83f4c07e38c6df3958ac743c3be6a38dea50e5109446385fcfe692ff
backbone/shard-005.bin 67090688 29390aeb6bc52ea192b7d259115922cfe7599d4ca6632f8fcf29e36f6c6adfae
backbone/shard-006.bin 53144320 49518efa5d4e382b9da5e4c2537589288acff9e191cbf2deabecc31694523423
backbone/shard-007.bin 67090688 e26b316ddcdde1a200529502c60359a0016888df91b7a84b5d633b354c263a68
backbone/shard-008.bin 67090688 193fa3416c553b939282c30bfb0468a882a3b3f20c1177baed6155b3545a7b1a
backbone/shard-009.bin 67090688 f98db299230cebb19c3022e13c00565d1f598db00774893b1a6f2674c8b045c7
backbone/shard-010.bin 1184000 75b3d78bb498e829e4a79255cf21fdf6ec59c1159869557dd887b484d13ba4e0
zac/shard-000.bin 6291456 10bd894273348c1591287cf452d247d1378a41dade7d343b3daa760d9ed20aae
zac/shard-001.bin 75497472 0fc3557b110124dc8d9f71900b85c39e758a000b6405134b33a7cc17ac8a03fc
zac/shard-002.bin 66758656 5c54ccdde348b10fcf36029d55d54d021344b81abbcfcdc5197cba19f97013e4
zac/shard-003.bin 67106816 234f64c8b089ff2b69a7fb4f2a0b3bc6167b657ea9b54298513c5fb5666c45cf
zac/shard-004.bin 29884152 c15a760b8a8164e9922fb59fd798c4295e2a31d308e3853db3d3b63ac6f1fe2e`
  .split('\n').map((l) => { const [name, size, sha] = l.split(' '); return { id: name, name, size: +size, sha, from: [FROM + name] }; });
export const WEIGHT = FILES.reduce((n, f) => n + f.size, 0);

/** Serve una scheda video che il browser sappia usare. `null` finché non si sa. */
export const able = signal<boolean | null>(typeof navigator !== 'undefined' && 'gpu' in navigator ? null : false);
type Adapter = { limits: { maxBufferSize: number; maxStorageBufferBindingSize: number }; info?: { isFallbackAdapter?: boolean } };
if (able.value === null) (navigator as unknown as { gpu: { requestAdapter: () => Promise<Adapter | null> } }).gpu.requestAdapter().then((a) => { able.value = !!a && !a.info?.isFallbackAdapter && a.limits.maxStorageBufferBindingSize >= 1.2e8; }, () => { able.value = false; });

let ctl: AbortController | null = null;
/** Quello che il magazzino non ha voluto tenere (disco pieno, finestra anonima): resta qui per questa volta. */
const loose = new Map<string, ArrayBuffer>();

/** Prende le voci (dal magazzino, o dalla rete se `net`) e le sveglia. I file già presi non si riscaricano. */
export async function wake(net: boolean) {
  if (!['none', 'error'].includes(zonos.value.s) || able.value === false) return;
  if (!net && zonos.value.s === 'error') return; // dopo un guasto si riparte solo se lo chiede l'utente
  const all = (await store('readonly', (s) => s.getAllKeys())) ?? [], have = new Set(all), ours = new Set<IDBValidKey>(FILES.map(key));
  // le voci di prima, quelle finte, non servono più: si libera lo spazio
  for (const k of all) if (!ours.has(k)) await store('readwrite', (s) => s.delete(k));
  if (!['none', 'error'].includes(zonos.value.s)) return;
  const miss = FILES.filter((f) => !have.has(key(f)) && !loose.has(f.name));
  if (miss.length && !net) return;
  if (miss.length) {
    const c = (ctl = new AbortController());
    let got = WEIGHT - miss.reduce((n, f) => n + f.size, 0), shown = got;
    zonos.value = { s: 'get', got };
    try {
      navigator.storage?.persist?.().catch(() => {});
      for (const f of miss) {
        const b = await grab(f, (n) => { got += n; if (Math.abs(got - shown) > 2e6) (shown = got), (zonos.value = { s: 'get', got }); }, c.signal);
        if ((await store('readwrite', (s) => s.put(b, key(f)))) === undefined) loose.set(f.name, b);
      }
    } catch (e) {
      zonos.value = c.signal.aborted ? { s: 'none' } : { s: 'error', why: navigator.onLine === false ? 'Sei senza connessione.' : `Non sono riuscito a scaricarle: ${e instanceof TypeError ? 'il server non risponde' : (e as Error).message}.` };
      return;
    }
  }
  zonos.value = { s: 'wake' };
  start();
}
export const cancel = () => ctl?.abort();
export async function remove() {
  down();
  cache.clear();
  loose.clear();
  for (const f of FILES) await store('readwrite', (s) => s.delete(key(f)));
  zonos.value = { s: 'none' };
}

// ---- il motore, che crede di parlare con un sito
const raw = (b: string) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0)).buffer as ArrayBuffer;
const text = (x: unknown) => new TextEncoder().encode(JSON.stringify(x)).buffer as ArrayBuffer;
/** Il file che il motore sta chiedendo, o niente se di quella parte facciamo a meno. */
async function file(name: string): Promise<ArrayBuffer | null> {
  if (name === 'voices/voices.json') return text(BASES.map((b) => ({ id: b.id, label: b.name, file: b.id, codes: b.id + '.codes', embedding: b.id + '.embedding.npy' })));
  if (name === 'laci/index.json') return text({ it: 'zonos3_mini_heads_it.json' });
  const v = /^voices\/(\w+)\.(codes|embedding)/.exec(name), b = v && BASES.find((x) => x.id === v[1]);
  if (b) return raw(v[2] === 'codes' ? b.codes : b.embedding);
  const f = FILES.find((x) => x.name === name);
  if (!f) return null;
  const got = loose.get(name)?.slice(0) ?? (await store<ArrayBuffer>('readonly', (s) => s.get(key(f))));
  if (got?.byteLength !== f.size) throw new Error('un file delle voci non c’è più');
  return got;
}
const HOME = 'https://voci.locale/';
/** Messo davanti al motore: le sue richieste diventano messaggi per la pagina. */
const PRELUDE = `(()=>{const w=new Map();let n=0;self.addEventListener('message',(e)=>{const m=e.data;if(m&&m.type==='secondo-file'){e.stopImmediatePropagation();const f=w.get(m.n);w.delete(m.n);f&&f(m)}});self.fetch=(u)=>new Promise((ok,no)=>{const k=++n;w.set(k,(m)=>m.why?no(new Error(m.why)):ok(new Response(m.b,{status:m.b?200:404,headers:m.b?{'content-length':String(m.b.byteLength)}:{}})));self.postMessage({type:'secondo-file',n:k,url:String(u&&u.url||u)})})})();\n`;
type Out = { type: 'secondo-file'; n: number; url: string } | { type: 'ready' } | { type: 'fatal'; message: string } | { type: 'res'; id: number; status: number } | { type: 'chunk'; id: number; data: ArrayBuffer } | { type: 'end'; id: number } | { type: 'progress' };

type Wave = Float32Array<ArrayBuffer>;
type Job = { k: string; id: number; body: object; urgent: boolean; done: (w: Wave | null) => void; p: Promise<Wave | null>; parts: ArrayBuffer[]; status: number };
let main: Worker | null = null, side: Worker | null = null, now: Job | null = null, todo: Job[] = [], seq = 0, limit = 0;
const cache = new Map<string, Wave>();

function down() {
  const old = [...todo, ...(now ? [now] : [])];
  clearTimeout(limit);
  main?.terminate();
  side?.terminate();
  (main = side = now = null), (todo = []);
  old.forEach((j) => j.done(null));
}
const crash = (why: string) => { down(); zonos.value = { s: 'error', why }; };
const spawn = (code: string) => {
  // non come modulo: con la pagina aperta dal disco Chrome lo rifiuterebbe
  const u = URL.createObjectURL(new Blob([`(()=>{"use strict";${code}\n})()`], { type: 'text/javascript' })), w = new Worker(u, { name: 'voci' });
  setTimeout(() => URL.revokeObjectURL(u), 20000);
  return w;
};
function start() {
  down();
  try { (main = spawn(PRELUDE + engine)), (side = spawn(codec)); } catch { return crash('Le voci non partono in questo browser.'); }
  const w = main, ch = new MessageChannel();
  const send = (m: object, t: Transferable[] = []) => w.postMessage(m, t);
  w.onerror = side.onerror = () => { if (main === w) crash('Le voci si sono fermate: forse la memoria della scheda video non basta.'); };
  w.onmessage = ({ data: m }: MessageEvent<Out>) => {
    if (main !== w) return;
    if (m.type === 'secondo-file') {
      const url = m.url.startsWith(HOME) ? m.url.slice(HOME.length) : '';
      return void file(url).then((b) => send({ type: 'secondo-file', n: m.n, b }, b ? [b] : []), (e) => send({ type: 'secondo-file', n: m.n, why: String(e.message ?? e) }));
    }
    if (m.type === 'ready') return void (loose.clear(), (zonos.value = { s: 'ready' }), next());
    if (m.type === 'fatal') return crash(/memory|lost/i.test(m.message) ? 'La memoria della scheda video non basta. Chiudi qualche altra pagina e riprova.' : `Le voci non partono: ${m.message}.`);
    if (m.type === 'progress' || !now || m.id !== now.id) return;
    if (m.type === 'res') now.status = m.status;
    if (m.type === 'chunk') now.parts.push(m.data);
    if (m.type === 'end') finish(now);
  };
  side.postMessage({ type: 'port' }, [ch.port2]);
  send({ type: 'init', base: HOME, cache: false, voicesPcm: {}, codecPort: ch.port1 }, [ch.port1]);
}
async function finish(j: Job) {
  clearTimeout(limit);
  now = null;
  let w: Wave | null = null;
  if (j.status === 200) w = tidy(new Float32Array(await new Blob(j.parts).arrayBuffer()));
  else console.warn('voce', j.status, await new Blob(j.parts).text());
  if (w) {
    cache.set(j.k, w);
    if (cache.size > 60) cache.delete(cache.keys().next().value!);
  }
  j.done(w);
  next();
}
function next() {
  if (zonos.value.s !== 'ready' || !main || now || !todo.length) return;
  const j = (now = todo.shift()!), b = new TextEncoder().encode(JSON.stringify(j.body)).buffer;
  // un numero nuovo a ogni invio: quello che resta di un lavoro interrotto non si mescola
  (j.id = ++seq), (j.parts = []), (j.status = 0);
  main.postMessage({ type: 'req', id: j.id, method: 'POST', path: '/v2/generate', headers: { 'content-type': 'application/json' }, body: b }, [b]);
  limit = window.setTimeout(() => crash('Le voci non rispondono più. Riprova.'), 90000);
}
function make(text: string, by: Line['by'], rate: number, urgent: boolean): Promise<Wave | null> {
  const body = request(text, by, rate), k = JSON.stringify(body), hit = cache.get(k);
  if (hit) return Promise.resolve(hit);
  let j = now?.k === k ? now : todo.find((x) => x.k === k);
  if (!j) {
    let done!: Job['done'];
    const p = new Promise<Wave | null>((ok) => (done = ok));
    todo.push((j = { k, id: 0, body, urgent, done, p, parts: [], status: 0 }));
  }
  if (urgent) {
    j.urgent = true;
    todo = [...todo.filter((x) => x.urgent), ...todo.filter((x) => !x.urgent)];
    // un lavoro che poteva aspettare lascia il posto e torna in coda
    if (now && !now.urgent) {
      main?.postMessage({ type: 'abort', id: now.id });
      clearTimeout(limit);
      todo.push(now);
      now = null;
    }
  }
  next();
  return j.p;
}
/** I blocchi di una battuta, da suonare in ordine. */
export const render = (l: Line, rate: number) => blocks(l.text).map((s) => make(s, l.by, rate, true));
/** Prepara in anticipo quello che probabilmente serve fra poco. Sostituisce i preparativi precedenti. */
export function warm(lines: Line[], rate: number) {
  if (zonos.value.s !== 'ready') return;
  const old = todo.filter((j) => !j.urgent);
  todo = todo.filter((j) => j.urgent);
  old.forEach((j) => j.done(null));
  for (const l of lines) for (const s of blocks(l.text)) void make(s, l.by, rate, false);
}
/** Chi parlava è stato interrotto: i blocchi che aspettavano non servono più. */
export function forget() {
  const old = todo.filter((j) => j.urgent);
  todo = todo.filter((j) => !j.urgent);
  old.forEach((j) => j.done(null));
}

/** Toglie il silenzio ai bordi, sfuma gli estremi e pareggia il volume: fra una frase e l'altra il modello cambia anche di molto. */
function tidy(w: Wave): Wave | null {
  let peak = 0;
  for (const v of w) peak = Math.max(peak, Math.abs(v));
  if (peak < 1e-3) return null;
  let a = 0, b = w.length - 1;
  while (a < b && Math.abs(w[a]) < peak * 0.02) a++;
  while (b > a && Math.abs(w[b]) < peak * 0.02) b--;
  const o = w.slice(Math.max(0, a - 1300), Math.min(w.length, b + 5200)), k = Math.min(500, o.length >> 2);
  // il volume si misura solo dove si parla, altrimenti le pause ingannano
  let sum = 0, n = 0;
  for (let i = 0; i + 882 <= o.length; i += 882) {
    let e = 0;
    for (let q = i; q < i + 882; q++) e += o[q] * o[q];
    if (e / 882 > (peak * 0.05) ** 2) (sum += e), (n += 882);
  }
  const gain = Math.min(0.97 / peak, 0.13 / (Math.sqrt(sum / (n || 1)) || 1));
  for (let i = 0; i < o.length; i++) o[i] *= gain * Math.min(1, i / k, (o.length - 1 - i) / k);
  return o;
}
