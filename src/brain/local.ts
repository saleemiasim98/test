// Un modello di linguaggio open che gira sulla scheda video, dentro il browser: Gemma 4 E2B di Google (Apache 2.0), con WebLLM.
// Solo sul sito: il file aperto dal disco non può avviare il suo motore, e dentro Claude il cervello ce lo mette lui.
import { signal } from '@preact/signals';
import { SMALL } from '../core/chat';
import { inClaude } from '../platform';

export type Brain = { s: 'none' } | { s: 'get'; part: number } | { s: 'wake' } | { s: 'ready' } | { s: 'error'; why: string };
export const mind = signal<Brain>({ s: 'none' });
/** Quanto pesa, in GB. */
export const HEAVY = 2.8;
const ID = 'gemma-4-E2B';
/** Modello e motore fissati a una revisione precisa. La libreria resta alla 0.2.86: dalla 0.2.87 su alcune schede scrive parole a caso. */
const MODEL = {
  model_id: ID, vram_required_MB: 3388, required_features: ['shader-f16'], overrides: { context_window_size: 4096 },
  model: 'https://huggingface.co/mlc-ai/gemma-4-E2B-it-q4f16_1-MLC/resolve/633df598b7a473759367855273c63912c9e2bc9a/', model_manifest: 'mlc-model-manifest.json', buffer_size_required_bytes: 201326592,
  model_lib: 'https://raw.githubusercontent.com/mlc-ai/binary-mlc-llm-libs/00fe7a40e57e5e8eb9fef87526a4bf28ad5846c0/web-llm-models/v0_2_86/base/gemma-4-E2B-it-q4f16_1_cs512-webgpu.wasm',
};
const web = typeof location !== 'undefined' && /^https?:$/.test(location.protocol) && !inClaude;
type Nav = Navigator & { gpu?: { requestAdapter: () => Promise<{ features: Set<string>; limits: { maxStorageBufferBindingSize: number } } | null> }; userAgentData?: { mobile: boolean } };
/** Serve un computer con una scheda video decente: sul telefono la memoria non basta. `null` finché non si sa. */
export const fits = signal<boolean | null>(null);
if (web) {
  const n = navigator as Nav, phone = n.userAgentData?.mobile ?? /Android|iPhone|iPad/i.test(n.userAgent);
  if (phone || !n.gpu) fits.value = false;
  else n.gpu.requestAdapter().then((a) => { fits.value = !!a && a.features.has('shader-f16') && a.limits.maxStorageBufferBindingSize >= 1e9; }, () => { fits.value = false; });
} else fits.value = false;

const KEY = 'secondo.cervello';
const has = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
const mark = (on: boolean) => { try { on ? localStorage.setItem(KEY, '1') : localStorage.removeItem(KEY); } catch { /* pazienza */ } };

type Out = { t: 'get'; part: number } | { t: 'wake' } | { t: 'ready' } | { t: 'fail'; why: string } | { t: 'word'; id: number; text: string } | { t: 'end'; id: number; why?: string };
type Job = { id: number; text: string; on: (t: string) => void; ok: (t: string) => void; no: (e: Error) => void; limit: number };
let w: Worker | null = null, job: Job | null = null, seq = 0;
function stop(why?: string) {
  w?.terminate();
  w = null;
  const j = job;
  job = null;
  if (j) (clearTimeout(j.limit), j.no(new Error(why ?? 'fermato')));
}
const broke = (why: string) => { stop(why); mind.value = { s: 'error', why }; };

/** Lo sveglia. Scarica solo se `net`, cioè se l'ha chiesto l'utente. */
export async function think(net: boolean) {
  if (!web || (mind.value.s !== 'none' && mind.value.s !== 'error') || (!net && (!has() || mind.value.s === 'error'))) return;
  mind.value = has() ? { s: 'wake' } : { s: 'get', part: 0 };
  navigator.storage?.persist?.().catch(() => {});
  const me = (w = new Worker(new URL('engine/llm/worker.js?2', document.baseURI), { type: 'module' }));
  me.onerror = () => { if (w === me) broke('Il cervello non parte in questo browser.'); };
  me.onmessage = ({ data: m }: MessageEvent<Out>) => {
    if (w !== me) return;
    if (m.t === 'get') { if (mind.value.s === 'get') mind.value = { s: 'get', part: m.part }; }
    else if (m.t === 'wake') mind.value = { s: 'wake' };
    else if (m.t === 'ready') (mark(true), (mind.value = { s: 'ready' }));
    else if (m.t === 'fail') broke(/quota|space/i.test(m.why) ? 'Non c’è abbastanza spazio sul disco per il browser.' : /fetch|network|cache/i.test(m.why) ? 'Lo scaricamento si è interrotto.' : /memory|lost|buffer/i.test(m.why) ? 'La memoria della scheda video non basta. Chiudi qualche altra pagina e riprova.' : 'Il cervello non è partito.');
    else if (job && m.id === job.id) {
      const j = job;
      if (m.t === 'word') return void (bump(j), (j.text += m.text), j.on(j.text));
      clearTimeout(j.limit);
      job = null;
      m.why ? j.no(new Error(m.why)) : j.ok(j.text);
    }
  };
  me.postMessage({ t: 'load', model: MODEL, warm: SMALL });
}
const bump = (j: Job) => { clearTimeout(j.limit); j.limit = window.setTimeout(() => broke('Il cervello si è bloccato. Riprova.'), 60000); };
export const pause = () => { stop(); mind.value = { s: 'none' }; };
export async function drop() {
  pause();
  mark(false);
  for (const k of ['webllm/model', 'webllm/config', 'webllm/wasm']) await caches.delete(k).catch(() => false);
}
export type Turn = { role: 'system' | 'user' | 'assistant'; content: string };
/** Una domanda alla volta: la nuova ferma la precedente. */
export function wonder(messages: Turn[], on: (t: string) => void, signal: AbortSignal): Promise<string> {
  if (!w || mind.value.s !== 'ready') return Promise.reject(new Error('non pronto'));
  const me = w, id = ++seq;
  if (job) (clearTimeout(job.limit), job.no(new Error('fermato')));
  return new Promise((ok, no) => {
    const j: Job = (job = { id, text: '', on, ok, no, limit: 0 });
    bump(j);
    signal.addEventListener('abort', () => { if (job === j) (me.postMessage({ t: 'stop' }), clearTimeout(j.limit), (job = null), no(new Error('fermato'))); }, { once: true });
    me.postMessage({ t: 'ask', id, messages });
  });
}
