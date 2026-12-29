// Le tue partite come libro: cosa si è giocato da una posizione, e com'è andata.
import type { Color } from './board';
import { fenAt, moverOf, type Analysis, type Game } from './game';
import type { Item } from './coach';

export type Way = { uci: string; n: number; score: number; mine: boolean };
export const posKey = (fen: string) => fen.split(' ').slice(0, 3).join(' ');
let cache: { items: Item[]; map: Map<string, Map<string, Way>> } | null = null;
function index(items: Item[]) {
  if (cache?.items === items) return cache.map;
  const map = new Map<string, Map<string, Way>>();
  for (const { g, a } of items) {
    const s = g.outcome === 'win' ? 1 : g.outcome === 'draw' ? 0.5 : 0;
    for (let i = 0; i < Math.min(24, a.plies.length); i++) {
      const k = posKey(fenAt(a, i)) + g.me, m = map.get(k) ?? new Map<string, Way>(), u = a.plies[i].uci, w = m.get(u) ?? { uci: u, n: 0, score: 0, mine: moverOf(a, i) === g.me };
      w.n++;
      w.score += s;
      m.set(u, w);
      map.set(k, m);
    }
  }
  cache = { items, map };
  return map;
}
/** Le mosse giocate da qui nelle tue partite, con la resa per te (0-1). */
export const ways = (items: Item[], fen: string, me: Color): Way[] => [...(index(items).get(posKey(fen) + me)?.values() ?? [])].map((w) => ({ ...w, score: w.score / w.n })).sort((x, y) => y.n - x.n);

/** Che livello valeva questa partita: il punteggio del giocatore, corretto da quanto è stato più o meno preciso della tua media. È una stima. */
export function level(a: Analysis, g: Game, c: Color, items: Item[]): number | null {
  const r = c === 'w' ? g.wr : g.br, xs = items.filter((x) => x.g.me && x.g.id !== g.id).map((x) => x.a.acc[x.g.me!]);
  if (!r || xs.length < 5 || a.plies.length < 12) return null;
  const mean = xs.reduce((p, q) => p + q, 0) / xs.length;
  return Math.max(100, Math.round((r + Math.max(-20, Math.min(20, a.acc[c] - mean)) * 25) / 50) * 50);
}
