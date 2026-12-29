// Le ricette delle voci: quali comandi di ZONOS3-Mini usare, e quanto, per ogni personaggio e ogni momento.
// I valori vengono dai limiti misurati dagli autori e da prove fatte qui, su 12 frasi per ricetta: più le emozioni sono
// spinte, più l'altezza della voce salta da una frase all'altra e sembra un'altra persona. Per questo le dosi sono basse
// e a fare il personaggio sono soprattutto i comandi "fissi": età, altezza, profondità, autorevolezza.
import { aloud, type Scene, type Who } from './cast';

/** Comando → dose. I nomi sono quelli del modello. */
export type Doses = Record<string, number>;
export type Mood = 'calma' | 'giusta' | 'vivace';
type Recipe = { base: string; seed: number; doses: Doses };
const AGE = 'identity.age', RANGE = 'pitch.pitch_range', PITCH = 'pitch.pitch', DEEP = 'texture.deep', BRIGHT = 'texture.shrill', FIRM = 'texture.authoritative', ROOM = 'room.clean';
const PACE = 'delivery.tempo', CHAT = 'delivery.conversational', LIVE = 'expressive.expressive', HAPPY = 'emotions.happy', CALM = 'emotions.serene';

export const RECIPES: Record<Who, Recipe> = {
  viola: { base: 'ginevra', seed: 3, doses: { [CHAT]: 1.5, [ROOM]: 1 } },
  bruma: { base: 'ginevra', seed: 3, doses: { [PITCH]: -1, [DEEP]: 2, [CALM]: 3, [PACE]: -0.5 } },
  pepe: { base: 'lorenzo', seed: 3, doses: { [AGE]: -1, [PITCH]: 1, [RANGE]: 0.5, [BRIGHT]: 1, [LIVE]: 1, [PACE]: 0.1 } },
  ottone: { base: 'lorenzo', seed: 3, doses: { [FIRM]: 2, [CHAT]: -1 } },
  olmo: { base: 'lorenzo', seed: 3, doses: { [AGE]: 1, [DEEP]: 2.5, [CALM]: 3, [PACE]: -0.35 } },
};
/** Fin dove ogni comando resta naturale. */
export const SAFE: Record<string, [number, number]> = {
  [AGE]: [-2, 2], [RANGE]: [-2, 2], [PITCH]: [-2, 2], [BRIGHT]: [0, 4], [DEEP]: [0, 4], [FIRM]: [0, 4], [ROOM]: [-2, 4],
  [PACE]: [-1, 1.2], [CHAT]: [-4, 4], [LIVE]: [-3, 4], [HAPPY]: [0, 3], [CALM]: [0, 5],
};
/** Il momento cambia appena il tono: quando va male più quiete, quando va bene un sorriso. */
const SHIFT: Partial<Record<Scene, Doses>> = {
  loss: { [CALM]: 0.8, [PACE]: -0.08 }, stuck: { [CALM]: 0.8, [PACE]: -0.08 }, rest: { [CALM]: 0.8, [PACE]: -0.08 },
  wow: { [HAPPY]: 0.5 }, praise: { [HAPPY]: 0.5 }, win: { [HAPPY]: 0.5 },
};
const MOOD: Record<Mood, Doses> = { calma: { [CALM]: 1.5, [PACE]: -0.2, [HAPPY]: -1 }, giusta: {}, vivace: { [CALM]: -1.5, [PACE]: 0.12, [LIVE]: 1.5 } };
/** Comandi che cambiano la persona: con una voce scelta a mano non servono, la si vuole com'è. */
const FIXED = /^(identity|pitch|texture|room)\./;

/** La richiesta per una battuta. `base` è la voce scelta dall'utente, se diversa; `rate` la sua velocità, 1.05 è il centro. */
export function request(text: string, by: Who, scene: Scene, rate: number, mood: Mood = 'giusta', base?: string) {
  // una o due parole da sole, con la voce modificata, a volte si tirano dietro parole inventate: lì si usa la voce originale
  const r = RECIPES[by], own = (!base || base === r.base) && text.split(' ').length > 2, d: Doses = {};
  for (const part of [r.doses, SHIFT[scene] ?? {}, MOOD[mood]]) for (const [k, v] of Object.entries(part)) if (own || !FIXED.test(k)) d[k] = (d[k] ?? 0) + v;
  const k = (rate || 1.05) / 1.05;
  // una dose di +1 accorcia a 0,78, una di −1 allunga a 1,45
  if (Math.abs(k - 1) > 0.01) d[PACE] = (d[PACE] ?? 0) + (k > 1 ? Math.log(k) / 0.25 : Math.log(k) / 0.37);
  const controls: Doses = {};
  for (const [n, v] of Object.entries(d)) {
    const [lo, hi] = SAFE[n], x = +Math.max(lo, Math.min(hi, v)).toFixed(2);
    if (x) controls[n] = x;
  }
  return { text, language: 'it', speaker_embedding_id: base ?? r.base, speaker_mode: own ? 'embedding' : 'reference', seed: r.seed, controls, laci: true, stream: false };
}

// ---- numeri: questo modello legge solo parole
const ONES = ['zero', 'uno', 'due', 'tre', 'quattro', 'cinque', 'sei', 'sette', 'otto', 'nove', 'dieci', 'undici', 'dodici', 'tredici', 'quattordici', 'quindici', 'sedici', 'diciassette', 'diciotto', 'diciannove'];
const TENS = ['', '', 'venti', 'trenta', 'quaranta', 'cinquanta', 'sessanta', 'settanta', 'ottanta', 'novanta'];
export function word(n: number): string {
  if (n < 20) return ONES[n];
  if (n < 100) {
    const t = TENS[Math.floor(n / 10)], u = n % 10;
    return (u === 1 || u === 8 ? t.slice(0, -1) : t) + (u === 0 ? '' : u === 3 ? 'tré' : ONES[u]);
  }
  if (n < 1000) return (n < 200 ? '' : ONES[Math.floor(n / 100)]) + (Math.floor((n % 100) / 10) === 8 ? 'cent' : 'cento') + (n % 100 ? word(n % 100) : '');
  if (n < 1e6) return (n < 2000 ? 'mille' : word(Math.floor(n / 1000)).replace(/tré$/, 'tre') + 'mila') + (n % 1000 ? word(n % 1000) : '');
  return String(n);
}
/** Il testo come va scritto per questo modello: caselle, percentuali, orari, vantaggi e numeri in lettere. */
export const written = (s: string) => aloud(s)
  .replace(/(\d)\.(\d{3})(?!\d)/g, '$1$2')
  .replace(/(?<=\p{L})(?=\d)|(?<=\d)(?=\p{L})/gu, ' ') // nei nickname
  .replace(/\b(\d{1,2}):(\d{2})\b/g, (_, h, m) => word(+h) + (+m ? ' e ' + word(+m) : ''))
  .replace(/([+\-−–])(?=\d)/g, (_, c, i, all) => (/[\d\p{L}]/u.test(all[i - 1] ?? ' ') ? ' a ' : c === '+' ? 'più ' : 'meno '))
  .replace(/(\d+)[.,](\d+)/g, (_, a, b) => `${word(+a)} virgola ${b.replace(/^0+(?=\d)/, (z: string) => z.replace(/0/g, 'zero ')).replace(/\d+$/, (x: string) => word(+x))}`)
  .replace(/\d+/g, (x) => word(+x))
  .replace(/\s*%/g, ' per cento')
  .replace(/[’‘]/g, "'").replace(/[“”"«»()]/g, '').replace(/\s*[…]/g, '...').replace(/\s*[–—]\s*/g, ', ')
  .replace(/\s+/g, ' ').trim();

/** Blocchi di frasi intere: il primo corto, così la voce parte subito, poi più lunghi, così l'intonazione resta unita. */
export function blocks(s: string, first = 150, max = 300): string[] {
  const out: string[] = [];
  for (const x of written(s).match(/[^.!?]+[.!?]*/g) ?? []) {
    const t = x.trim(), l = out[out.length - 1];
    if (!/[\p{L}]/u.test(t)) continue;
    // una o due parole da sole vengono male: si attaccano a quello che c'è vicino
    if (l && (l.length + t.length < (out.length === 1 ? first : max) || t.split(' ').length < 3 || l.split(' ').length < 3)) out[out.length - 1] = l + ' ' + t;
    else out.push(t);
  }
  return out;
}
