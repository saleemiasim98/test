import { Chess } from 'chess.js';
import { useMemo, useRef, useState } from 'preact/hooks';
import { colorOf, parseBoard, sqIdx, sqName, type Color } from '../core/board';
import type { Shape } from '../core/words';
import { men } from '../store';

const urls = { ...import.meta.glob('../pieces/*.svg', { query: '?url', import: 'default', eager: true }), ...import.meta.glob('../pieces2/*.svg', { query: '?url', import: 'default', eager: true }) } as Record<string, string>;
export const pieceUrl = (p: string) => urls[`../pieces${men.value === 'merida' ? '2' : ''}/${colorOf(p)}${p.toUpperCase()}.svg`];

type Man = { id: number; p: string; sq: number };
let uid = 0;
/** Abbina i pezzi vecchi ai nuovi, così scivolano invece di sparire e riapparire. */
function follow(old: Man[], b: string[]): Man[] {
  const next: Man[] = [], left = new Set<number>(), pool = [...old];
  b.forEach((p, sq) => {
    if (!p) return;
    const i = pool.findIndex((m) => m.sq === sq && m.p === p);
    if (i >= 0) next.push(pool.splice(i, 1)[0]);
    else left.add(sq);
  });
  for (const sq of left) {
    const c = pool.map((m, i) => ({ m, i })).filter((x) => x.m.p === b[sq]);
    c.sort((x, y) => dist(x.m.sq, sq) - dist(y.m.sq, sq));
    if (c[0]) next.push({ ...pool.splice(c[0].i, 1)[0], sq });
    else next.push({ id: ++uid, p: b[sq], sq });
  }
  return next.sort((x, y) => x.id - y.id);
}
const dist = (a: number, b: number) => Math.hypot((a >> 3) - (b >> 3), (a & 7) - (b & 7));

export type BoardProps = {
  fen: string; view: Color; last?: string | null; shapes?: Shape[]; marks?: Record<number, string>; heat?: number[] | null;
  badge?: { sq: number; mark: string; cls: string } | null; canMove?: Color | 'both' | null; onMove?: (uci: string) => void; onTap?: (sq: number) => void; small?: boolean; bare?: boolean; label?: string; tint?: string | null;
};

export function Board({ fen, view, last, shapes = [], marks = {}, heat, badge, canMove, onMove, onTap, small, bare, label, tint }: BoardProps) {
  const set = useRef<Man[]>([]), key = useRef('');
  const b = useMemo(() => parseBoard(fen), [fen]);
  if (key.current !== fen) (set.current = follow(set.current, b)), (key.current = fen);
  const [sel, setSel] = useState<number | null>(null);
  const [drag, setDrag] = useState<{ sq: number; x: number; y: number } | null>(null);
  const [promo, setPromo] = useState<{ from: number; to: number } | null>(null);
  const root = useRef<HTMLDivElement>(null), [ink, setInk] = useState<{ fen: string; xs: Shape[] }>({ fen: '', xs: [] }), pen = useRef(-1), own = ink.fen === fen ? ink.xs : [];
  const turn = fen.split(' ')[1] as Color;
  const mine = (sq: number) => !!onMove && !!b[sq] && colorOf(b[sq]) === turn && (canMove === 'both' || canMove === turn);
  const targets = useMemo(() => {
    if (sel === null || !b[sel]) return new Set<number>();
    try {
      return new Set(new Chess(fen).moves({ square: sqName(sel) as never, verbose: true }).map((m) => sqIdx((m as { to: string }).to)));
    } catch {
      return new Set<number>();
    }
  }, [sel, fen]);
  const xy = (sq: number) => (view === 'w' ? [sq & 7, sq >> 3] : [7 - (sq & 7), 7 - (sq >> 3)]);
  const at = (e: PointerEvent) => {
    const r = root.current!.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * 8), y = Math.floor(((e.clientY - r.top) / r.height) * 8);
    if (x < 0 || y < 0 || x > 7 || y > 7) return -1;
    return view === 'w' ? y * 8 + x : (7 - y) * 8 + 7 - x;
  };
  const play = (from: number, to: number) => {
    setSel(null);
    if (b[from].toLowerCase() === 'p' && (to >> 3 === 0 || to >> 3 === 7)) return setPromo({ from, to });
    onMove!(sqName(from) + sqName(to));
  };
  const down = (e: PointerEvent) => {
    if (promo) return;
    const sq = at(e);
    if (sq < 0) return;
    if (onTap) return onTap(sq);
    if (e.button === 2) return void (pen.current = sq);
    if (own.length) setInk({ fen: '', xs: [] });
    if (!onMove || e.button) return;
    if (sel !== null && targets.has(sq)) return play(sel, sq);
    if (!mine(sq)) return setSel(null);
    root.current!.setPointerCapture(e.pointerId);
    setSel(sq);
    setDrag({ sq, x: e.clientX, y: e.clientY });
  };
  const move = (e: PointerEvent) => drag && setDrag({ ...drag, x: e.clientX, y: e.clientY });
  const up = (e: PointerEvent) => {
    if (e.button === 2 && pen.current >= 0) {
      const a = pen.current, z = at(e), n: Shape = a === z ? { sq: a, kind: 'info' } : { from: a, to: z, kind: 'info' }, k = JSON.stringify(n);
      pen.current = -1;
      if (z >= 0) setInk({ fen, xs: own.some((s) => JSON.stringify(s) === k) ? own.filter((s) => JSON.stringify(s) !== k) : [...own, n] });
      return;
    }
    if (!drag) return;
    const sq = at(e), from = drag.sq;
    setDrag(null);
    if (sq !== from && targets.has(sq)) play(from, sq);
  };
  const box = root.current?.getBoundingClientRect();
  const lf = last ? sqIdx(last.slice(0, 2)) : -1, lt = last ? sqIdx(last.slice(2, 4)) : -1;
  const pct = (n: number) => n * 12.5 + '%';
  return (
    <div class={'board' + (small ? ' small' : '') + (onMove || onTap ? ' live' : '') + (tint ? ' tint c-' + tint : '')} ref={root} role="img" aria-label={label ?? 'Scacchiera'}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => setDrag(null)} onContextMenu={(e) => !small && e.preventDefault()}>
      {Array.from({ length: 64 }, (_, i) => {
        const [x, y] = xy(i), dark = ((i >> 3) + (i & 7)) % 2 === 1, h = heat?.[i] ?? 0;
        return (
          <div key={i} class={`sq ${dark ? 'dk' : 'lt'}${i === lf || i === lt ? ' last' : ''}${i === sel ? ' sel' : ''} ${marks[i] ?? ''}`} style={{ left: pct(x), top: pct(y) }}>
            {h !== 0 && <i class={h > 0 === (view === 'w') ? 'heat us' : 'heat them'} style={{ opacity: Math.min(0.75, 0.2 + Math.abs(h) * 0.17) }} />}
            {!small && !bare && x === 0 && <span class="rk">{8 - (i >> 3)}</span>}
            {!small && !bare && y === 7 && <span class="fl">{'abcdefgh'[i & 7]}</span>}
            {targets.has(i) && <i class={b[i] ? 'ring' : 'dot'} />}
          </div>
        );
      })}
      {set.current.map((m) => {
        const [x, y] = xy(m.sq), d = drag?.sq === m.sq && box;
        const st = d ? { transform: `translate(${((drag!.x - box.left) / box.width) * 800 - 50}%, ${((drag!.y - box.top) / box.height) * 800 - 50}%)`, transition: 'none', zIndex: 5 } : { transform: `translate(${x * 100}%, ${y * 100}%)` };
        return <div key={m.id} class="man" style={{ ...st, backgroundImage: `url("${pieceUrl(m.p)}")` }} />;
      })}
      <Shapes shapes={[...shapes, ...own]} xy={xy} />
      {badge && (
        <b class={'stamp c-' + badge.cls} style={{ left: pct(xy(badge.sq)[0] + 1), top: pct(xy(badge.sq)[1]), translate: `${xy(badge.sq)[0] === 7 ? '-104%' : '-72%'} ${xy(badge.sq)[1] === 0 ? '4%' : '-28%'}` }}>{badge.mark}</b>
      )}
      {promo && (
        <div class="promo" onPointerDown={(e) => e.stopPropagation()}>
          {['q', 'n', 'r', 'b'].map((p) => (
            <button key={p} aria-label={{ q: 'Donna', n: 'Cavallo', r: 'Torre', b: 'Alfiere' }[p]} style={{ backgroundImage: `url("${pieceUrl(turn === 'w' ? p.toUpperCase() : p)}")` }}
              onClick={() => { onMove!(sqName(promo.from) + sqName(promo.to) + p); setPromo(null); }} />
          ))}
        </div>
      )}
    </div>
  );
}

function Shapes({ shapes, xy }: { shapes: Shape[]; xy: (sq: number) => number[] }) {
  if (!shapes.length) return null;
  return (
    <svg class="shapes" viewBox="0 0 800 800" aria-hidden="true">
      {shapes.map((s, i) => {
        if ('sq' in s) {
          const [x, y] = xy(s.sq);
          return <circle key={i} class={'k-' + s.kind} cx={x * 100 + 50} cy={y * 100 + 50} r="44" fill="none" stroke-width="7" />;
        }
        const [x1, y1] = xy(s.from).map((v) => v * 100 + 50), [x2, y2] = xy(s.to).map((v) => v * 100 + 50);
        const L = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L, uy = (y2 - y1) / L, ex = x2 - ux * 18, ey = y2 - uy * 18;
        const hx = ex - ux * 40, hy = ey - uy * 40, sx = x1 + ux * 26, sy = y1 + uy * 26;
        return (
          <g key={i} class={'k-' + s.kind}>
            <line x1={sx} y1={sy} x2={hx} y2={hy} stroke-width="17" stroke-linecap="round" />
            <polygon points={`${ex},${ey} ${hx - uy * 27},${hy + ux * 27} ${hx + uy * 27},${hy - ux * 27}`} stroke="none" />
          </g>
        );
      })}
    </svg>
  );
}
