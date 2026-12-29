import { signal } from '@preact/signals';
import { breaths, CAST, type Line, type Who } from '../core/cast';
import { spoken } from '../core/tutor';
import { tts } from '../platform';
import { cast, rate, sound, voice } from '../store';
import * as z from '../voice/zonos';
let ctx: AudioContext | null = null;
/** Un tocco di legno, sintetizzato: niente file audio da scaricare. */
export function knock(kind: 'move' | 'take' | 'check' | 'good' | 'bad' = 'move') {
  if (sound.value === 'off' || !navigator.userActivation?.hasBeenActive) return;
  try {
    ctx ??= new AudioContext();
    const t = ctx.currentTime;
    const hit = (f: number, at: number, len: number, vol: number, type: OscillatorType = 'triangle') => {
      const o = ctx!.createOscillator(), g = ctx!.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f, t + at);
      o.frequency.exponentialRampToValueAtTime(f * 0.55, t + at + len);
      g.gain.setValueAtTime(vol, t + at);
      g.gain.exponentialRampToValueAtTime(0.0001, t + at + len);
      o.connect(g).connect(ctx!.destination);
      o.start(t + at);
      o.stop(t + at + len);
    };
    if (kind === 'move') hit(240, 0, 0.07, 0.25);
    if (kind === 'take') hit(300, 0, 0.05, 0.3), hit(170, 0.04, 0.1, 0.3);
    if (kind === 'check') hit(240, 0, 0.07, 0.25), hit(620, 0.05, 0.16, 0.12, 'sine');
    if (kind === 'good') hit(520, 0, 0.12, 0.14, 'sine'), hit(780, 0.1, 0.2, 0.14, 'sine');
    if (kind === 'bad') hit(190, 0, 0.2, 0.2);
  } catch { /* audio non disponibile */ }
}
export const knockSan = (san: string) => knock(/[+#]/.test(san) ? 'check' : san.includes('x') ? 'take' : 'move');

/** Chi sta parlando adesso: gli avatar muovono la bocca guardando qui. */
export const talking = signal<Who | null>(null);

// ---- voci naturali del browser: Edge ne ha di italiane, gratis. Quelle normali di Windows e Chrome suonano da robot: mai usate.
let voices: SpeechSynthesisVoice[] = [];
const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
export const natural = signal(false);
const load = () => {
  voices = (synth?.getVoices() ?? []).filter((v) => /natural|neural|premium|enhanced/i.test(v.name) && /^it/i.test(v.lang));
  natural.value = voices.length > 0;
};
load();
synth?.addEventListener?.('voiceschanged', load);
const browserVoice = (who: Who) => voices.find((v) => v.name.includes(CAST[who].natural)) ?? voices[0];

/** Da dove esce la voce in questo momento: quelle scaricate, poi le naturali del browser. */
export const source = (): 'zonos' | 'claude' | 'browser' | null => (z.zonos.value.s === 'ready' ? 'zonos' : natural.value ? 'browser' : tts.value ? 'claude' : null);
export const canTalk = () => source() !== null;

export const hush = () => {
  turn?.abort();
  synth?.cancel();
  tts.value?.stop();
};
/** Da chiamare al primo clic: i browser lasciano partire il suono solo dopo un gesto. */
export const unlock = () => { try { ctx ??= new AudioContext(); void ctx.resume(); } catch { /* niente audio */ } };

const wait = (ms: number, signal: AbortSignal) => new Promise<void>((ok) => {
  if (signal.aborted) return ok();
  const t = setTimeout(ok, ms);
  signal.addEventListener('abort', () => (clearTimeout(t), ok()), { once: true });
});
/** Il browser tiene l'audio fermo finché non c'è un gesto. Quello che si avvia da fermo resta in coda e poi parte tutto insieme: quindi si controlla prima. */
async function awake(signal: AbortSignal): Promise<boolean> {
  unlock();
  for (let i = 0; i < 12 && ctx && ctx.state !== 'running' && !signal.aborted; i++) await wait(25, signal);
  return ctx?.state === 'running';
}
/** Suona un pezzo e fa respirare il bordo del ritratto col volume vero. */
async function play(w: Float32Array<ArrayBuffer>, signal: AbortSignal): Promise<void> {
  if (!(await awake(signal))) return wait((w.length / z.RATE) * 1000, signal);
  if (signal.aborted || !ctx) return;
  const c = ctx;
  return new Promise((ok) => {
    const b = c.createBuffer(1, w.length, z.RATE), s = c.createBufferSource(), an = c.createAnalyser(), buf = new Float32Array(512);
    b.copyToChannel(w, 0);
    s.buffer = b;
    an.fftSize = 512;
    s.connect(an).connect(c.destination);
    let live = true, y = 0;
    const glow = () => {
      if (!live) return;
      an.getFloatTimeDomainData(buf);
      let e = 0;
      for (const v of buf) e += v * v;
      y = y * 0.5 + Math.min(1, Math.sqrt(e / buf.length) * 7) * 0.5;
      document.querySelectorAll<HTMLElement>('.av.on').forEach((x) => x.style.setProperty('--loud', y.toFixed(2)));
      requestAnimationFrame(glow);
    };
    // comunque finisca, il suono si ferma e si stacca: niente resta in sospeso
    const end = () => {
      if (!live) return;
      live = false;
      clearTimeout(limit);
      signal.removeEventListener('abort', end);
      try { s.stop(); } catch { /* già finita */ }
      s.disconnect();
      an.disconnect();
      ok();
    };
    const limit = setTimeout(end, (w.length / z.RATE) * 1000 + 1500);
    signal.addEventListener('abort', end, { once: true });
    s.onended = end;
    s.start();
    glow();
  });
}
const read = (text: string, signal: AbortSignal) => wait(700 + text.length * 42, signal);

const PAUSE = 160;
let turn: AbortController | null = null, last: Promise<void> = Promise.resolve();
/** Dice una battuta. Parla una voce alla volta: chi arriva fa tacere chi c'era, e aspetta che abbia finito davvero. */
export function utter(l: Line, signal: AbortSignal): Promise<void> {
  turn?.abort();
  const c = (turn = new AbortController()), before = last, stop = () => c.abort();
  if (signal.aborted) c.abort();
  signal.addEventListener('abort', stop, { once: true });
  return (last = before.then(() => talk(l, c.signal)).catch(() => {}).finally(() => signal.removeEventListener('abort', stop)));
}
async function talk(l: Line, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return;
  const off = new Promise<null>((ok) => signal.addEventListener('abort', () => ok(null), { once: true }));
  // se le voci si stanno svegliando si aspetta: cominciare con un'altra e poi cambiare confonde
  for (let i = 0; i < 100 && voice.value === 'on' && z.zonos.value.s === 'wake' && !signal.aborted; i++) await wait(200, signal);
  if (signal.aborted) return;
  const from = voice.value === 'on' ? source() : null, pace = (+rate.value || 1.05) / 1.05;
  if (!from) return read(l.text, signal);
  try {
    if (from === 'claude') {
      const t = tts.value!, stop = () => t.stop();
      signal.addEventListener('abort', stop, { once: true });
      talking.value = l.by;
      try { await Promise.race([t.speak(spoken(l.text).slice(0, 1990), { rate: Math.max(0.9, Math.min(1.3, pace)), voice: CAST[l.by].tone }), off]); } catch { if (!signal.aborted) await read(l.text, signal); } finally { signal.removeEventListener('abort', stop); }
    } else if (from === 'zonos') {
      signal.addEventListener('abort', z.forget, { once: true });
      for (const p of z.render(l, +rate.value)) {
        const w = await Promise.race([p, off]);
        if (signal.aborted) break;
        if (!w) { await wait(900, signal); continue; }
        talking.value = l.by;
        await play(w, signal);
        await wait(PAUSE, signal);
      }
      signal.removeEventListener('abort', z.forget);
    } else {
      const v = browserVoice(l.by)!;
      talking.value = l.by;
      for (const part of breaths(l.text)) {
        if (signal.aborted) break;
        await new Promise<void>((ok) => {
          const u = new SpeechSynthesisUtterance(part), limit = setTimeout(done, 6000 + part.length * 160);
          function done() {
            clearTimeout(limit);
            signal.removeEventListener('abort', stop);
            ok();
          }
          const stop = () => (synth!.cancel(), done());
          signal.addEventListener('abort', stop, { once: true });
          u.voice = v;
          u.lang = v.lang;
          u.rate = pace;
          u.onend = u.onerror = done;
          synth!.speak(u);
        });
        await wait(PAUSE, signal);
      }
    }
  } finally {
    talking.value = null;
  }
}
/** Un testo, detto da chi l'utente ha scelto. */
export const say = (text: string): Line => ({ by: cast.value, text });
export const speak = (text: string, signal: AbortSignal) => utter(say(text), signal);
export const prepare = (ls: Line[]) => { if (voice.value === 'on' && source() === 'zonos') z.warm(ls, +rate.value); };
