import { spoken } from '../core/tutor';
import { inClaude, tts } from '../platform';
import { claudeVoice, rate, sound, voice, voiceName } from '../store';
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

let voices: SpeechSynthesisVoice[] = [];
const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
const load = () => (voices = synth?.getVoices().filter((v) => v.lang.toLowerCase().startsWith('it')) ?? []);
load();
synth?.addEventListener?.('voiceschanged', load);
/** Voci italiane, dalla più naturale alla più robotica. */
export function italian(): SpeechSynthesisVoice[] {
  if (!voices.length) load();
  const rank = (v: SpeechSynthesisVoice) => (/natural|neural|premium|enhanced/i.test(v.name) ? 0 : /google/i.test(v.name) ? 1 : v.localService ? 3 : 2);
  return [...voices].sort((a, b) => rank(a) - rank(b));
}
const current = () => italian().find((v) => v.name === voiceName.value) ?? italian()[0];
export const hush = () => (synth?.cancel(), tts.value?.stop());
/** C'è una voce che può parlare adesso? */
export const canTalk = () => !!tts.value || italian().length > 0;

/** Legge ad alta voce, una frase alla volta (i browser tagliano i testi lunghi). Senza voce aspetta il tempo di lettura. */
export async function speak(text: string, signal: AbortSignal): Promise<void> {
  const wait = (ms: number) => new Promise<void>((ok) => {
    const t = setTimeout(ok, ms);
    signal.addEventListener('abort', () => (clearTimeout(t), ok()), { once: true });
  });
  if (voice.value === 'on' && tts.value) {
    // voce di Claude: tutta la battuta in una lettura sola, più naturale
    const t = tts.value, stop = () => t.stop();
    signal.addEventListener('abort', stop, { once: true });
    try {
      await t.speak(spoken(text).slice(0, 1990), { rate: Math.max(0.7, Math.min(1.5, +rate.value || 1.05)), ...(claudeVoice.value && { voice: claudeVoice.value }) });
      return;
    } catch {
      if (signal.aborted) return;
    } finally {
      signal.removeEventListener('abort', stop);
    }
  }
  const v = voice.value === 'on' && !inClaude ? current() : undefined;
  if (!v || !synth) return wait(700 + text.length * 42);
  for (const part of spoken(text).match(/[^.!?:]+[.!?:]*/g) ?? []) {
    if (signal.aborted) return;
    if (!part.trim()) continue;
    await new Promise<void>((ok) => {
      const u = new SpeechSynthesisUtterance(part.trim()), limit = setTimeout(done, 4000 + part.length * 130);
      function done() {
        clearTimeout(limit);
        signal.removeEventListener('abort', stop);
        ok();
      }
      const stop = () => (synth!.cancel(), done());
      signal.addEventListener('abort', stop, { once: true });
      u.voice = v;
      u.lang = v.lang;
      u.rate = +rate.value || 1.05;
      u.onend = u.onerror = done;
      synth!.speak(u);
    });
    if (/[?!]$/.test(part.trim())) await wait(160);
  }
}
