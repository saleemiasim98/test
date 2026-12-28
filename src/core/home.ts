// "Posizioni di casa": le posizioni d'apertura in cui torni sempre, e cosa ci giochi di solito.
import { Chess } from 'chess.js';
import type { Color } from './board';
import type { Analyst } from './engine';
import { forSide, parsePgn, winPct, type Game } from './game';

export type Spot = { fen: string; me: Color; n: number; score: number; moves: { uci: string; san: string; n: number; score: number }[]; path: string[] };
export type Verdict = Spot & { usual: Spot['moves'][0]; best: string; pv: string[]; reply: string[]; loss: number };

const PLIES = 16;
export function spots(games: Game[], min = 3): Spot[] {
  const map = new Map<string, Spot & { pts: number; mv: Map<string, { uci: string; san: string; n: number; pts: number }> }>();
  for (const g of games) {
    if (!g.me || !g.outcome) continue;
    let p;
    try { p = parsePgn(cut(g.pgn)); } catch { continue; }
    const pts = g.outcome === 'win' ? 1 : g.outcome === 'draw' ? 0.5 : 0;
    p.moves.slice(0, PLIES).forEach((m, i) => {
      if (m.color !== g.me || i < 2) return;
      const key = m.before.split(' ').slice(0, 4).join(' ') + g.me;
      const s = map.get(key) ?? { fen: m.before, me: g.me!, n: 0, score: 0, pts: 0, moves: [], mv: new Map(), path: p.moves.slice(0, i).map((x) => x.san) };
      const uci = m.from + m.to + (m.promotion ?? ''), v = s.mv.get(uci) ?? { uci, san: m.san, n: 0, pts: 0 };
      v.n++; v.pts += pts; s.n++; s.pts += pts;
      s.mv.set(uci, v);
      map.set(key, s);
    });
  }
  return [...map.values()].filter((s) => s.n >= min).sort((a, b) => b.n - a.n)
    .map(({ pts, mv, ...s }) => ({ ...s, score: pts / s.n, moves: [...mv.values()].sort((a, b) => b.n - a.n).map((v) => ({ uci: v.uci, san: v.san, n: v.n, score: v.pts / v.n })) }));
}
/** Bastano le prime mosse: leggere partite intere sarebbe lento. */
const cut = (pgn: string) => {
  if (/\[FEN /.test(pgn)) return ''; // posizione di partenza diversa: non è un'apertura
  const i = pgn.search(/\b1\./), body = pgn.slice(i), stop = body.search(new RegExp(`\\b${PLIES / 2 + 1}\\.`));
  return stop > 0 ? body.slice(0, stop) : body;
};

/** Trova le abitudini d'apertura che costano: stessa posizione, stessa mossa sbagliata, più volte. */
export async function badHabits(games: Game[], eng: Analyst, o: { signal?: AbortSignal; onStep?: (d: number, n: number) => void } = {}): Promise<Verdict[]> {
  const todo = spots(games).slice(0, 36), out: Verdict[] = [];
  let d = 0;
  await Promise.all(todo.map(async (s) => {
    const top = await eng.go(s.fen, { nodes: 150000, multipv: 1, signal: o.signal });
    const w = forSide(winPct(top.lines[0].ev), s.me);
    for (const m of s.moves.filter((x) => x.n >= 2)) {
      if (m.uci === top.lines[0].pv[0]) continue;
      const c = new Chess(s.fen);
      c.move(m.san);
      if (c.isGameOver()) continue;
      const r = await eng.go(c.fen(), { nodes: 150000, multipv: 1, signal: o.signal });
      const loss = w - forSide(winPct(r.lines[0].ev), s.me);
      if (loss >= 7) out.push({ ...s, usual: m, best: top.lines[0].pv[0], pv: top.lines[0].pv, reply: r.lines[0].pv, loss });
    }
    o.onStep?.(++d, todo.length);
  }));
  return out.sort((a, b) => b.loss * b.usual.n - a.loss * a.usual.n).slice(0, 8);
}
