// Solitario: ogni mossa è una presa, ogni pezzo può prendere al massimo due volte, alla fine ne resta uno solo.
import { attacksFrom, type Board } from './board';

/** Costruito all'indietro da un pezzo solo, quindi una soluzione c'è sempre. */
export function makeSolo(n: number, rnd: () => number = Math.random): { b: Board; way: [number, number][] } {
  for (;;) {
    let b: Board = new Array(64).fill(''), used = new Map<number, number>();
    const way: [number, number][] = [], s = Math.floor(rnd() * 64);
    b[s] = 'K';
    used.set(s, 0);
    for (let tries = 0; used.size < n && tries < 400; tries++) {
      const at = [...used.keys()], to = at[Math.floor(rnd() * at.length)], p = b[to];
      if (used.get(to)! >= 2) continue;
      const x = b.slice();
      x[to] = '';
      const from = Math.floor(rnd() * 64);
      if (x[from] || from === to) continue;
      if (p === 'P' && (from >> 3 === 7 || from >> 3 === 0)) continue;
      x[from] = p;
      const eaten = 'QRRBBNNPP'[Math.floor(rnd() * 9)];
      if (eaten === 'P' && (to >> 3 === 0 || to >> 3 === 7)) continue;
      x[to] = eaten;
      if (!attacksFrom(x, from).includes(to)) continue;
      const u = new Map(used);
      u.delete(to);
      u.set(from, used.get(to)! + 1);
      u.set(to, 0);
      b = x;
      used = u;
      way.unshift([from, to]);
    }
    if (used.size === n) return { b, way };
  }
}
export const soloOk = (b: Board, left: number[], from: number, to: number) => !!b[from] && !!b[to] && from !== to && b[to] !== 'K' && left[from] > 0 && attacksFrom(b, from).includes(to);
export function soloMove(b: Board, left: number[], from: number, to: number) {
  const x = b.slice(), l = left.slice();
  x[to] = x[from], x[from] = '', l[to] = l[from] - 1, l[from] = 0;
  return { b: x, left: l };
}
export const boardFen = (b: Board, tail = 'w - - 0 1') => Array.from({ length: 8 }, (_, r) => { let s = '', e = 0; for (let c = 0; c < 8; c++) { const p = b[r * 8 + c]; if (!p) e++; else (s += (e || '') + p), (e = 0); } return s + (e || ''); }).join('/') + ' ' + tail;
