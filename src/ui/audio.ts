import { sound, voice } from '../store';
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

/** Legge ad alta voce e si risolve quando ha finito; senza voce italiana aspetta il tempo di lettura. */
export function speak(text: string, signal: AbortSignal): Promise<void> {
  const ms = 900 + text.length * 48;
  return new Promise((ok) => {
    const synth = window.speechSynthesis;
    const v = voice.value === 'on' ? synth?.getVoices().find((x) => x.lang.startsWith('it')) : undefined;
    let t = 0;
    const end = () => (clearTimeout(t), ok());
    signal.addEventListener('abort', () => (synth?.cancel(), end()), { once: true });
    if (v) {
      const u = new SpeechSynthesisUtterance(text);
      u.voice = v;
      u.lang = v.lang;
      u.rate = 1.08;
      u.onend = u.onerror = end;
      synth.speak(u);
      t = window.setTimeout(end, ms * 2.2);
    } else t = window.setTimeout(end, ms);
  });
}
