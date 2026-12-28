// Sintesi vocale Supertonic 3 dentro un worker: testo -> durata -> rumore -> 5/8 passi di ripulitura -> suono.
import * as ort from 'onnxruntime-web/wasm';
type In =
  | { t: 'load'; files: Record<string, ArrayBuffer> }
  | { t: 'say'; id: number; text: string; sid: number; speed: number; urgent: boolean }
  | { t: 'drop'; id: number };
const post = (m: unknown, tr: Transferable[] = []) => (self as unknown as { postMessage: (m: unknown, t: Transferable[]) => void }).postMessage(m, tr);
const RATE = 44100, CHUNK = 3072, DIM = 144;
let idx: Int32Array, voices: Float32Array, dp: ort.InferenceSession, te: ort.InferenceSession, ve: ort.InferenceSession, vo: ort.InferenceSession;
/** Millisecondi per passo e per blocco di suono su questo computer: decide quanti passi ci possiamo permettere. */
let cost = 0;
const dead = new Set<number>();
const breathe = () => new Promise<void>((ok) => { const c = new MessageChannel(); c.port1.onmessage = () => (c.port1.close(), ok()); c.port2.postMessage(0); });
const F = (d: Float32Array, s: number[]) => new ort.Tensor('float32', d, s);

async function load(f: Record<string, ArrayBuffer>) {
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmBinary = f.wasm;
  const open = (b: ArrayBuffer) => ort.InferenceSession.create(new Uint8Array(b), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  dp = await open(f.duration);
  te = await open(f.text);
  ve = await open(f.vector);
  vo = await open(f.vocoder);
  idx = new Int32Array(f.index);
  voices = new Float32Array(f.voices, 48); // intestazione: 6 interi a 64 bit con le dimensioni
}

async function say(m: Extract<In, { t: 'say' }>): Promise<Float32Array<ArrayBuffer> | null> {
  const ids = BigInt64Array.from([...`<it>${m.text.normalize('NFKD').replace(/[’‘´`]/g, "'").replace(/[–—]/g, '-')}</it>`].map((c) => idx[c.codePointAt(0)!] ?? -1).filter((x) => x >= 0).map(BigInt));
  const n = ids.length, I = new ort.Tensor('int64', ids, [1, n]), M = F(new Float32Array(n).fill(1), [1, 1, n]);
  const ttl = F(voices.slice(m.sid * 12800, (m.sid + 1) * 12800), [1, 50, 256]), sdp = F(voices.slice(128000 + m.sid * 128, 128000 + (m.sid + 1) * 128), [1, 8, 16]);
  const secs = ((await dp.run({ text_ids: I, style_dp: sdp, text_mask: M })).duration.data as Float32Array)[0] / m.speed;
  const emb = (await te.run({ text_ids: I, style_ttl: ttl, text_mask: M })).text_emb;
  const len = Math.ceil(Math.floor(secs * RATE) / CHUNK), lm = F(new Float32Array(len).fill(1), [1, 1, len]);
  const room = cost ? (secs * 1000 * 0.75) / (cost * len) : 6;
  const steps = Math.max(5, Math.min(8, Math.floor(m.urgent ? room : room * 2)));
  let x = Float32Array.from({ length: DIM * len }, () => Math.sqrt(-2 * Math.log(Math.max(1e-4, Math.random()))) * Math.cos(2 * Math.PI * Math.random()));
  for (let s = 0; s < steps; s++) {
    await breathe();
    if (dead.delete(m.id)) return null;
    const t0 = performance.now();
    x = (await ve.run({ noisy_latent: F(x, [1, DIM, len]), text_emb: emb, style_ttl: ttl, latent_mask: lm, text_mask: M, current_step: F(new Float32Array([s]), [1]), total_step: F(new Float32Array([steps]), [1]) })).denoised_latent.data as Float32Array<ArrayBuffer>;
    const c = (performance.now() - t0) / len;
    cost = cost ? cost * 0.8 + c * 0.2 : c;
  }
  const w = (await vo.run({ latent: F(x, [1, DIM, len]) })).wav_tts.data as Float32Array<ArrayBuffer>;
  return tidy(w.slice(0, Math.floor(secs * RATE)));
}
/** Toglie il silenzio ai bordi, sfuma gli estremi, pareggia il volume fra le voci. */
function tidy(w: Float32Array<ArrayBuffer>) {
  let a = 0, b = w.length - 1, peak = 0, sum = 0;
  while (a < b && Math.abs(w[a]) < 0.008) a++;
  while (b > a && Math.abs(w[b]) < 0.008) b--;
  const o = w.slice(Math.max(0, a - 900), Math.min(w.length, b + 2600)), k = Math.min(400, o.length >> 2);
  for (const v of o) (peak = Math.max(peak, Math.abs(v))), (sum += v * v);
  const gain = Math.min(0.95 / (peak || 1), 0.09 / (Math.sqrt(sum / o.length) || 1));
  for (let i = 0; i < o.length; i++) o[i] *= gain * Math.min(1, i / k, (o.length - 1 - i) / k);
  return o;
}

let queue: Promise<unknown> = Promise.resolve();
self.onmessage = ({ data: m }: MessageEvent<In>) => {
  if (m.t === 'drop') return void dead.add(m.id);
  queue = queue.then(async () => {
    try {
      if (m.t === 'load') return await load(m.files), post({ t: 'ready' });
      if (dead.delete(m.id)) return post({ t: 'none', id: m.id });
      const t0 = performance.now(), w = await say(m);
      dead.delete(m.id);
      if (w) post({ t: 'wav', id: m.id, w, ms: performance.now() - t0 }, [w.buffer]);
      else post({ t: 'none', id: m.id });
    } catch (e) {
      post({ t: 'error', id: 'id' in m ? m.id : -1, why: String(e).slice(0, 300) });
    }
  });
};
