// I nomi dei pezzi in italiano, con articoli e generi al posto giusto.
import { attacksFrom, parseBoard, sqIdx, sqName } from './board';

type G = { n: string; art: string; f: boolean };
const N: Record<string, G> = {
  p: { n: 'pedone', art: 'il ', f: false }, n: { n: 'cavallo', art: 'il ', f: false }, b: { n: 'alfiere', art: "l'", f: false },
  r: { n: 'torre', art: 'la ', f: true }, q: { n: 'donna', art: 'la ', f: true }, k: { n: 're', art: 'il ', f: false },
};
const g = (p: string) => N[p.toLowerCase()];
export const nome = (p: string) => g(p).n;
export const il = (p: string) => g(p).art + g(p).n;
export const un = (p: string) => (g(p).f ? 'una ' : 'un ') + g(p).n;
export const il2 = (p: string, mine: boolean) => (g(p).f ? 'la ' : 'il ') + (mine ? (g(p).f ? 'tua ' : 'tuo ') : g(p).f ? 'sua ' : 'suo ') + g(p).n;
export const al2 = (p: string, mine: boolean) => 'a' + (g(p).f ? 'lla ' : 'l ') + il2(p, mine).slice(3);
export const dal2 = (p: string, mine: boolean) => 'da' + (g(p).f ? 'lla ' : 'l ') + il2(p, mine).slice(3);
export const di2 = (p: string, mine: boolean) => 'de' + (g(p).f ? 'lla ' : 'l ') + il2(p, mine).slice(3);
export const su2 = (p: string, mine: boolean) => 'su' + (g(p).f ? 'lla ' : 'l ') + il2(p, mine).slice(3);
export const lo = (p: string) => (g(p).f ? 'la' : 'lo');
export const o = (p: string, m: string, f: string) => (g(p).f ? f : m);
export const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
export const join = (xs: string[]) => (xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + (/^e/i.test(xs[xs.length - 1]) ? ' ed ' : ' e ') + xs[xs.length - 1]);
export const points = (n: number) => (n === 1 ? '1 punto' : n + ' punti');

/** "Cavallo in f3", "Donna prende in h8", "Arrocco corto": la mossa a parole, senza sigle. */
export function inWords(fen: string, uci: string): string {
  const b = parseBoard(fen), f = sqIdx(uci.slice(0, 2)), t = sqIdx(uci.slice(2, 4)), p = b[f];
  if (!p) return uci;
  if (p.toLowerCase() === 'k' && Math.abs((f & 7) - (t & 7)) === 2) return (t & 7) === 6 ? 'Arrocco corto' : 'Arrocco lungo';
  const take = b[t] || (p.toLowerCase() === 'p' && (f & 7) !== (t & 7));
  // due pezzi uguali possono andare nella stessa casa: allora si dice da dove parte
  const twin = !'kp'.includes(p.toLowerCase()) && b.some((q, i) => q === p && i !== f && reach(b, i, t));
  return `${cap(nome(p))}${twin || (take && p.toLowerCase() === 'p') ? ' ' + sqName(f) : ''} ${take ? 'prende in' : 'in'} ${sqName(t)}${uci[4] ? `, diventa ${nome(uci[4])}` : ''}`;
}
const reach = (b: string[], i: number, t: number) => attacksFrom(b, i).includes(t);
