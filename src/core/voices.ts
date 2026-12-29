// Cosa si chiede a ZONOS3-Mini: la voce originale, senza ritocchi. Ogni regolazione in più la fa cambiare da una frase all'altra.
import { aloud, type Who } from './cast';

/** La richiesta per un pezzo di testo. `rate` è la velocità scelta, 1.05 è il centro e non tocca niente. */
export function request(text: string, by: Who, rate: number) {
  const k = (rate || 1.05) / 1.05;
  // una dose di +1 accorcia a 0,78, una di −1 allunga a 1,45
  const pace = Math.abs(k - 1) < 0.01 ? 0 : +Math.max(-1, Math.min(1.2, k > 1 ? Math.log(k) / 0.25 : Math.log(k) / 0.37)).toFixed(2);
  return { text, language: 'it', speaker_embedding_id: by, speaker_mode: 'embedding', seed: 3, laci: true, stream: false, ...(pace ? { controls: { 'delivery.tempo': pace } } : {}) };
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
export function blocks(s: string, first = 240, max = 400): string[] {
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
