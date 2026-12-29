import { signal } from '@preact/signals';
import { breaths, CAST, delivery, line, whoFor, type Line, type Scene, type Who } from '../core/cast';
import { spoken } from '../core/tutor';
import { tts } from '../platform';
import { bases, cast, moods, phrase, picks, rate, sound, voice } from '../store';
import { forget, neural, RATE, render, warm } from '../voice/neural';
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

// ---- voci naturali del browser. Edge ne ha di ottime, gratis, senza scaricare niente. Quelle normali di Windows e Chrome suonano da robot: mai usate.
export type Natural = { id: string; name: string; it: boolean };
let voices: SpeechSynthesisVoice[] = [];
const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
export const natural = signal<Natural[]>([]);
const short = (n: string) => n.replace(/^Microsoft /, '').replace(/ Online.*| - .*| \(.*/g, '').replace(/Multilingual$/, '');
const load = () => {
  const all = (synth?.getVoices() ?? []).filter((v) => /natural|neural|premium|enhanced/i.test(v.name) && !/undefined/.test(v.name)), it = all.filter((v) => /^it/i.test(v.lang));
  // le voci multilingue parlano italiano con un filo d'accento: in fondo alla lista, per chi le vuole
  voices = it.length ? [...it, ...all.filter((v) => !/^it/i.test(v.lang) && /multilingual/i.test(v.name))] : [];
  natural.value = voices.map((v) => ({ id: v.name, name: short(v.name), it: /^it/i.test(v.lang) }));
};
load();
synth?.addEventListener?.('voiceschanged', load);
export function browserVoice(who: Who): SpeechSynthesisVoice | undefined {
  return voices.find((v) => v.name === picks.value[who]) ?? CAST[who].natural.map((n) => voices.find((v) => v.name.includes(n))).find(Boolean) ?? voices[0];
}

/** Da dove esce la voce in questo momento: quelle scaricate per la scheda video, poi le naturali del browser. */
export const source = (): 'zonos' | 'claude' | 'neural' | 'browser' | null => (z.zonos.value.s === 'ready' ? 'zonos' : natural.value.length ? 'browser' : tts.value ? 'claude' : neural.value.s === 'ready' ? 'neural' : null);
export const canTalk = () => source() !== null;
const how = (): z.How => ({ rate: +rate.value, mood: (w) => moods.value[w], base: (w) => bases.value[w] });

let playing: AudioBufferSourceNode | null = null;
export const hush = () => {
  synth?.cancel();
  tts.value?.stop();
  try { playing?.stop(); } catch { /* già finita */ }
};
/** Da chiamare al primo clic: i browser lasciano partire il suono solo dopo un gesto. */
export const unlock = () => { try { ctx ??= new AudioContext(); void ctx.resume(); } catch { /* niente audio */ } };

const wait = (ms: number, signal: AbortSignal) => new Promise<void>((ok) => {
  if (signal.aborted) return ok();
  const t = setTimeout(ok, ms);
  signal.addEventListener('abort', () => (clearTimeout(t), ok()), { once: true });
});
/** Suona una frase e muove la bocca dell'avatar col volume vero. */
function play(w: Float32Array<ArrayBuffer>, signal: AbortSignal): Promise<void> {
  return new Promise((ok) => {
    unlock();
    if (!ctx || signal.aborted) return ok();
    const b = ctx.createBuffer(1, w.length, RATE), s = ctx.createBufferSource(), an = ctx.createAnalyser(), buf = new Float32Array(512);
    b.copyToChannel(w, 0);
    s.buffer = b;
    an.fftSize = 512;
    s.connect(an).connect(ctx.destination);
    let live = true, y = 0;
    const lips = () => {
      if (!live) return;
      an.getFloatTimeDomainData(buf);
      let e = 0;
      for (const v of buf) e += v * v;
      y = y * 0.5 + Math.min(1, Math.sqrt(e / buf.length) * 7) * 0.5;
      document.querySelectorAll<HTMLElement>('.av.on').forEach((x) => x.style.setProperty('--mouth', y.toFixed(2)));
      requestAnimationFrame(lips);
    };
    const end = () => {
      if (!live) return;
      live = false;
      clearTimeout(limit);
      signal.removeEventListener('abort', cut);
      if (playing === s) playing = null;
      ok();
    };
    const cut = () => { try { s.stop(); } catch { /* già finita */ } end(); };
    const limit = setTimeout(end, (w.length / RATE) * 1000 + 1500); // se l'audio è bloccato non si resta appesi
    signal.addEventListener('abort', cut, { once: true });
    s.onended = end;
    playing = s;
    s.start();
    lips();
  });
}
const read = (text: string, signal: AbortSignal) => wait(700 + text.length * 42, signal);

/** Dice una battuta con la voce del personaggio. Senza voce aspetta il tempo di leggerla. */
export async function utter(l: Line, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return;
  const from = voice.value === 'on' ? source() : null, d = delivery(l.by, l.scene, +rate.value);
  if (!from) return read(l.text, signal);
  try {
    if (from === 'claude') {
      const t = tts.value!, stop = () => t.stop();
      signal.addEventListener('abort', stop, { once: true });
      talking.value = l.by;
      try { await t.speak(spoken(l.text).slice(0, 1990), { rate: Math.max(0.9, Math.min(1.3, d.speed)), voice: CAST[l.by].tone }); } catch { if (!signal.aborted) await read(l.text, signal); } finally { signal.removeEventListener('abort', stop); }
    } else if (from === 'neural' || from === 'zonos') {
      const drop = from === 'zonos' ? z.forget : forget;
      signal.addEventListener('abort', drop, { once: true });
      const off = new Promise<null>((ok) => signal.addEventListener('abort', () => ok(null), { once: true }));
      for (const p of from === 'zonos' ? z.render(l, how()) : render(l, +rate.value)) {
        const w = await Promise.race([p, off]);
        if (signal.aborted) break;
        if (!w) { await wait(900, signal); continue; }
        talking.value = l.by;
        await play(w, signal);
        await wait(d.gap, signal);
      }
      signal.removeEventListener('abort', drop);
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
          u.rate = d.speed;
          u.onend = u.onerror = done;
          synth!.speak(u);
        });
        await wait(d.gap, signal);
      }
    }
  } finally {
    if (talking.value === l.by) talking.value = null;
  }
}
/** Assegna la battuta al personaggio giusto e, a volte, gli fa aggiungere una frase sua. */
export const stage = (scene: Scene, text: string): Line => line(cast.value, scene, text, phrase);
/** Come sopra ma senza aggiunte: per i testi che devono restare quelli. */
export const speak = (text: string, signal: AbortSignal, scene: Scene = 'chat') => utter({ by: whoFor(cast.value, scene), scene, text }, signal);
export const prepare = (ls: Line[]) => {
  if (voice.value !== 'on') return;
  if (source() === 'zonos') z.warm(ls, how());
  if (source() === 'neural') warm(ls, +rate.value);
};
