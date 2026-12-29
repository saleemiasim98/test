// Lettura dei PGN e analisi della partita.
import { Chess, type Move } from 'chess.js';
import {
  apply, applyUci, bestCaptureOf, colorOf, exchange, hanging, heavyMaterial, legalCapture, openedLines, other, parseBoard, pinsBy, realTargets,
  attackers, between, material, sqIdx, val, type Board, type Color,
} from './board';
import type { Analyst, Eval, Line, Result } from './engine';
import { detectOpening, type Opening } from './openings';

export type Outcome = 'win' | 'loss' | 'draw';
export type Game = {
  id: string; url?: string; pgn: string; end: number; timeClass: string; tc?: string; rated: boolean;
  white: string; black: string; wr?: number; br?: number; result: string; how?: string;
  me: Color | null; outcome: Outcome | null; owner?: string;
};
export type Cls = 'brilliant' | 'great' | 'best' | 'excellent' | 'good' | 'book' | 'forced' | 'inaccuracy' | 'mistake' | 'miss' | 'blunder';
export type Tag =
  | 'enprise' | 'ignored' | 'opened' | 'undefended' | 'poison' | 'fork' | 'pin' | 'mate' | 'seq' | 'stalemate'
  | 'miss-mate' | 'miss-free' | 'miss-fork' | 'far';
export type Phase = 'opening' | 'middle' | 'end';
export type Ply = {
  san: string; uci: string; fen: string; ev: Eval; win: number; // dopo la mossa, win = % del Bianco
  lines: Line[]; // linee migliori DOPO la mossa
  loss: number; acc: number; cls: Cls; tags: Tag[]; phase: Phase; clock?: number; spent?: number;
};
export type Analysis = {
  id: string; v: number; at: number; start: string; first: { ev: Eval; win: number; lines: Line[] };
  plies: Ply[]; acc: { w: number; b: number }; opening: Opening | null; book: number;
};
export const VERSION = 1;

export const winPct = (e: Eval) =>
  e.mate !== undefined ? (e.cp > 0 ? 100 : 0) : 100 / (1 + Math.exp(-0.00368208 * Math.max(-1500, Math.min(1500, e.cp))));
export const forSide = (w: number, c: Color) => (c === 'w' ? w : 100 - w);
export const isBad = (c: Cls) => c === 'inaccuracy' || c === 'mistake' || c === 'blunder' || c === 'miss';
export const isSerious = (c: Cls) => c === 'mistake' || c === 'blunder' || c === 'miss';

// ---------------------------------------------------------------- PGN

export type Parsed = { headers: Record<string, string>; start: string; moves: Move[]; clocks: (number | undefined)[]; result: string };

/** Accetta anche testo sporco: commenti, varianti, frasi prima o dopo la partita. */
export function parsePgn(text: string): Parsed {
  const headers: Record<string, string> = {};
  let body = text.replace(/\[\s*(\w+)\s+"([^"]*)"\s*\]/g, (_, k, v) => ((headers[k] = v), ' '));
  while (/\([^()]*\)/.test(body)) body = body.replace(/\([^()]*\)/g, ' ');
  const start = headers.FEN || new Chess().fen();
  const ch = new Chess(start);
  const moves: Move[] = [], clocks: (number | undefined)[] = [];
  let result = '';
  for (const m of body.matchAll(/\{([^}]*)\}|(1-0|0-1|1\/2-1\/2|\*)|\d+\.+|\$\d+|([^\s{}]+)/g)) {
    if (m[1] !== undefined) {
      const c = m[1].match(/%clk\s+(\d+):(\d+):(\d+(?:\.\d+)?)/);
      if (c && moves.length) clocks[moves.length - 1] = +c[1] * 3600 + +c[2] * 60 + +c[3];
    } else if (m[2]) {
      result = m[2];
      break;
    } else if (m[3]) {
      const san = m[3].replace(/[!?]+$/, '').replace(/^0-0-0/, 'O-O-O').replace(/^0-0/, 'O-O');
      try {
        moves.push(ch.move(san));
      } catch {
        if (moves.length) break; // testo dopo la partita
      }
    }
  }
  if (!moves.length) throw new Error('Non ho trovato mosse in questo testo. Incolla il PGN completo: su chess.com lo trovi in Condividi, scheda PGN.');
  if (!result) result = headers.Result ?? '?'; // '*' = in corso, '?' = non si sa
  if (!/^[01]/.test(result) && ch.isCheckmate()) result = ch.turn() === 'w' ? '0-1' : '1-0';
  return { headers, start, moves, clocks, result };
}

/** Divide un testo con più partite incollate di fila. */
export function splitPgns(text: string): string[] {
  const out: string[] = [];
  let cur = '', seenMoves = false;
  for (const line of text.split(/\r?\n/)) {
    const isTag = /^\s*\[\s*\w+\s+"/.test(line);
    if (isTag && seenMoves) {
      out.push(cur);
      cur = '';
      seenMoves = false;
    }
    if (!isTag && /\b\d+\.+\s*\S/.test(line)) seenMoves = true;
    cur += line + '\n';
  }
  if (cur.trim()) out.push(cur);
  return out.filter((p) => /\b1\.+\s*\S/.test(p.replace(/\[[^\]]*\]/g, '')));
}

function hash(s: string) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

export function gameFromPgn(pgn: string, nick = ''): Game {
  const p = parsePgn(pgn), h = p.headers;
  const link = h.Link || (/^https?:/.test(h.Site ?? '') ? h.Site : '');
  const idm = link.match(/(\d{7,})/);
  const white = h.White || 'Bianco', black = h.Black || 'Nero', n = nick.toLowerCase();
  const me: Color | null = n && white.toLowerCase() === n ? 'w' : n && black.toLowerCase() === n ? 'b' : null;
  const outcome = !me || !/^[01]/.test(p.result) ? null : p.result === '1/2-1/2' ? 'draw' : (p.result === '1-0') === (me === 'w') ? 'win' : 'loss';
  const d = Date.parse(`${(h.UTCDate || h.Date || '').replace(/\./g, '-')}T${h.UTCTime || h.EndTime?.split(' ')[0].padStart(8, '0') || '12:00:00'}Z`);
  return {
    id: idm ? 'c' + idm[1] : 'p' + hash(p.moves.map((m) => m.san).join(' ') + white + black),
    url: link || undefined, pgn, end: Number.isNaN(d) ? 0 : Math.floor(d / 1000), timeClass: 'pgn', tc: h.TimeControl, rated: false,
    white, black, wr: +h.WhiteElo || undefined, br: +h.BlackElo || undefined, result: p.result, how: h.Termination, me, outcome,
  };
}

// ---------------------------------------------------------------- perché una mossa è sbagliata

export type Cause =
  | { t: 'mate'; n: number }
  | { t: 'stalemate' }
  | { t: 'enprise' | 'poison'; sq: number; by: number; took?: string; guard?: number }
  | { t: 'ignored' | 'undefended'; sq: number; by: number }
  | { t: 'opened'; sq: number; by: number; through: number }
  | { t: 'fork'; from: number; to: number; targets: number[] }
  | { t: 'pin'; from: number; to: number; pinned: number; behind: number }
  | { t: 'seq'; points: number }
  | { t: 'none' };

/** Saldo di materiale alla fine della linea, quando le prese sono finite. */
function netAfter(b: Board, pv: string[], c: Color) {
  let last = material(b, c);
  for (let i = 0; i < Math.min(pv.length, 10); i++) {
    b = applyUci(b, pv[i]);
    const nx = pv[i + 1];
    if (!nx || !b[sqIdx(nx.slice(2, 4))]) last = material(b, c);
  }
  return last;
}

export function causeOf(A: Board, uci: string, B: Board, replies: Line[], evAfter: Eval, mover: Color): Cause {
  const from = sqIdx(uci.slice(0, 2)), to = sqIdx(uci.slice(2, 4));
  const pv = replies[0]?.pv ?? [];
  const mateAgainst = evAfter.mate !== undefined && evAfter.cp > 0 !== (mover === 'w');
  if (mateAgainst && Math.abs(evAfter.mate!) <= 5) return { t: 'mate', n: Math.max(1, Math.abs(evAfter.mate!)) };
  if (!pv.length) return { t: 'none' };
  const rf = sqIdx(pv[0].slice(0, 2)), rt = sqIdx(pv[0].slice(2, 4));
  if (B[rt] && colorOf(B[rt]) === mover && exchange(B, rf, rt) > 0) {
    if (rt === to) {
      if (A[to]) {
        // ha preso un pezzo difeso
        if (exchange(A, from, to) < 0) return { t: 'poison', sq: to, by: rf, took: A[to] };
      }
      return { t: 'enprise', sq: to, by: rf };
    }
    const line = openedLines(A, B, from).find((o) => o.slider === rf && o.target === rt);
    if (line) return { t: 'opened', sq: rt, by: rf, through: from };
    if (A[rt] === B[rt]) {
      if (bestCaptureOf(A, rt)) return { t: 'ignored', sq: rt, by: rf };
      if (attackers(A, rt, mover).includes(from)) return { t: 'undefended', sq: rt, by: rf };
    }
    return { t: 'enprise', sq: rt, by: rf };
  }
  const C = applyUci(B, pv[0]);
  const targets = realTargets(C, rt);
  if (targets.length >= 2 && !bestCaptureOf(C, rt)) return { t: 'fork', from: rf, to: rt, targets };
  const pin = pinsBy(C, rt).find((p) => !pinsBy(B, rf).some((q) => q.pinned === p.pinned) && val(C[p.pinned]) >= 3);
  if (pin && !bestCaptureOf(C, rt)) return { t: 'pin', from: rf, to: rt, pinned: pin.pinned, behind: pin.behind };
  // perdita di materiale che arriva qualche mossa dopo: conta il saldo, non le singole prese
  const net = netAfter(B, pv, mover) - material(A, mover);
  if (net <= -2) return { t: 'seq', points: -net };
  return { t: 'none' };
}

export type Merit =
  | { t: 'mate'; n: number }
  | { t: 'free'; sq: number; piece: string; gain: number }
  | { t: 'fork'; to: number; targets: number[] }
  | { t: 'saves'; from: number; to: number }
  | { t: 'covers'; sq: number }
  | { t: 'stops-mate' }
  | { t: 'pin'; pinned: number; behind: number }
  | { t: 'castle' } | { t: 'promo' } | { t: 'check' } | { t: 'develops' } | { t: 'none' };

export function meritOf(A: Board, uci: string, ev: Eval, mover: Color, mateIfNot = false, san = ''): Merit {
  const from = sqIdx(uci.slice(0, 2)), to = sqIdx(uci.slice(2, 4)), foe = other(mover);
  if (ev.mate !== undefined && ev.cp > 0 === (mover === 'w')) return { t: 'mate', n: Math.max(1, Math.abs(ev.mate)) };
  const B = applyUci(A, uci);
  if (uci[4]) return { t: 'promo' };
  if (A[to] && colorOf(A[to]) === foe) {
    const g = exchange(A, from, to);
    if (g > 0) return { t: 'free', sq: to, piece: A[to], gain: g };
  }
  if (mateIfNot) return { t: 'stops-mate' };
  const targets = realTargets(B, to);
  if (targets.length >= 2 && !bestCaptureOf(B, to)) return { t: 'fork', to, targets };
  const was = hanging(A, mover, 2), now = hanging(B, mover, 2);
  if (was.some((h) => h.sq === from) && !now.length) return { t: 'saves', from, to };
  const covered = was.find((h) => h.sq !== from && !now.some((n) => n.sq === h.sq));
  if (covered && !now.length && (attackers(B, covered.sq, mover).length > attackers(A, covered.sq, mover).length || between(covered.by, covered.sq).includes(to))) return { t: 'covers', sq: covered.sq };
  if (san.startsWith('O-O')) return { t: 'castle' };
  const pin = pinsBy(B, to)[0];
  if (pin && val(B[pin.pinned]) >= 3 && !bestCaptureOf(B, to)) return { t: 'pin', pinned: pin.pinned, behind: pin.behind };
  if (san.includes('+')) return { t: 'check' };
  const home = mover === 'w' ? 7 : 0;
  if ('nb'.includes(A[from].toLowerCase()) && from >> 3 === home) return { t: 'develops' };
  return { t: 'none' };
}

// ---------------------------------------------------------------- analisi

/** Le analisi salvate prima che esistesse "ottima" si aggiornano da sole. */
export function upgrade(a: Analysis): Analysis {
  for (const p of a.plies) if (p.cls === 'good' && p.loss <= 2) p.cls = 'excellent';
  return a;
}
const hm0 = heavyMaterial;
const lossAcc = (l: number) => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * l) - 3.1669));

/** Precisione di un giocatore. Le mosse in `fixed` contano come perfette: serve per dire quanto vale un errore corretto. */
export function accOf(plies: Ply[], first: Color, c: Color, fixed?: Set<number>, phase?: Phase): number {
  const xs = plies.flatMap((x, i) => ((i % 2 === 0) === (first === c) && (!phase || x.phase === phase) ? [fixed?.has(i + 1) ? 100 : x.acc] : []));
  if (!xs.length) return 0;
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length, harm = xs.length / xs.reduce((a, b) => a + 1 / Math.max(8, b), 0);
  return Math.round((mean + harm) * 5) / 10;
}

export type Quality = 'fast' | 'normal' | 'deep';
const NODES: Record<Quality, [number, number]> = { fast: [25000, 90000], normal: [70000, 260000], deep: [300000, 1500000] };

export type AnalyzeOpts = { quality?: Quality; signal?: AbortSignal; onProgress?: (done: number, total: number, wins: (number | null)[]) => void; onDraft?: (a: Analysis) => void };

type Pos = { fen: string; over: Eval | null; stale: boolean; legal: number };

export async function analyze(game: Pick<Game, 'id' | 'pgn'>, eng: Analyst, o: AnalyzeOpts = {}): Promise<Analysis> {
  const p = parsePgn(game.pgn);
  const [n1, n2] = NODES[o.quality ?? 'normal'];
  const pos: Pos[] = [p.start, ...p.moves.map((m) => m.after)].map((fen) => {
    const c = new Chess(fen);
    const mate = c.isCheckmate(), stale = c.isStalemate();
    const over: Eval | null = mate ? { cp: c.turn() === 'w' ? -10000 : 10000, mate: 0 } : stale || c.isInsufficientMaterial() ? { cp: 0 } : null;
    return { fen, over, stale, legal: c.moves().length };
  });
  const res: (Result | null)[] = new Array(pos.length).fill(null);
  const wins: (number | null)[] = pos.map((x) => (x.over ? winPct(x.over) : null));
  let done = 0;
  const run = async (i: number, nodes: number) => {
    if (!pos[i].over) {
      const r = await eng.go(pos[i].fen, { nodes, multipv: 3, signal: o.signal });
      if (r.lines.length) res[i] = r;
      wins[i] = winPct(res[i]?.lines[0]?.ev ?? { cp: 0 });
    }
  };
  const tick = () => o.onProgress?.(++done, pos.length, wins);
  await Promise.all(pos.map((_, i) => run(i, n1).then(tick)));
  const evOf = (i: number): Eval => pos[i].over ?? res[i]?.lines[0]?.ev ?? { cp: 0 };
  const build = (): Analysis => {
    const { opening, last } = detectOpening(pos.map((x) => x.fen));
    const plies: Ply[] = [];
    const tc = p.headers.TimeControl?.match(/^(\d+)(?:\+(\d+))?$/);
    p.moves.forEach((m, i) => {
      const c = m.color as Color, uci = m.from + m.to + (m.promotion ?? '');
      const A = parseBoard(pos[i].fen), B = parseBoard(pos[i + 1].fen);
      const ev = evOf(i + 1), evB = evOf(i), lines = res[i]?.lines ?? [], best = lines[0], next = res[i + 1]?.lines ?? [];
      const before = forSide(winPct(evB), c), after = forSide(winPct(ev), c);
      const isBest = best?.pv[0] === uci || (m.san.endsWith('#'));
      const loss = isBest ? 0 : Math.max(0, before - after);
      const prev = plies[i - 1];
      const ownMate = (e: Eval) => e.mate !== undefined && e.cp > 0 === (c === 'w');
      const tags: Tag[] = [];
      let cls: Cls = pos[i].legal === 1 ? 'forced' : isBest || loss < 0.6 ? 'best' : loss <= 2 ? 'excellent' : loss <= 5 ? 'good' : loss <= 10 ? 'inaccuracy' : loss <= 20 ? 'mistake' : 'blunder';
      const lostMate = !isBest && ownMate(evB) && Math.abs(evB.mate!) <= 3 && !ownMate(ev);
      if (cls !== 'forced') {
        if (i + 1 <= last && loss < 8 && !m.captured?.match(/[nbrq]/)) cls = 'book';
        else if (lostMate && loss < 20) cls = 'miss';
        else if (cls === 'best' && isBest && before < 95 && after > 45) {
          const second = lines[1] ? forSide(winPct(lines[1].ev), c) : null;
          const to = sqIdx(m.to), offered = hanging(B, c, 2).filter((h) => val(h.piece) >= 3 && (h.sq === to || !bestCaptureOf(A, h.sq)))[0];
          const paid = offered ? offered.gain - (m.captured ? val(m.captured) : 0) : 0;
          const takesFree = m.captured && exchange(A, sqIdx(m.from), to) > 0;
          const recapture = i > 0 && p.moves[i - 1].captured && p.moves[i - 1].to === m.to;
          if (paid >= 2 && after >= 55 && !m.san.endsWith('#')) cls = 'brilliant';
          else if (second !== null && after - second >= 18 && !takesFree && !recapture && !inCheckNow(pos[i].fen)) cls = 'great';
        } else if ((cls === 'mistake' || cls === 'blunder') && prev && isSerious(prev.cls) && after >= 40) cls = 'miss';
      }
      if (isBad(cls)) {
        if (before > 60 && (pos[i + 1].stale || (before > 90 && after < 60 && pos[i + 1].legal <= 2 && hm0(B) <= 9 && !attackers(B, sqIdx(uci.slice(2, 4)), other(c)).length))) tags.push('stalemate');
        else {
          const k = causeOf(A, uci, B, next, ev, c);
          if (k.t !== 'none') tags.push(k.t);
          if ('by' in k && 'sq' in k && 'brq'.includes(B[k.by].toLowerCase()) && Math.max(Math.abs((k.by >> 3) - (k.sq >> 3)), Math.abs((k.by & 7) - (k.sq & 7))) >= 3) tags.push('far');
        }
        if (best) {
          const g = meritOf(A, best.pv[0], best.ev, c);
          if (lostMate) tags.unshift('miss-mate');
          else if (g.t === 'free' && g.gain >= 2 && best.pv[0].slice(2, 4) !== m.to) tags[g.gain >= 3 && !tags.includes('mate') ? 'unshift' : 'push']('miss-free');
          else if (g.t === 'fork') tags.push('miss-fork');
        }
      }
      const hm = heavyMaterial(A);
      const own = p.clocks[i], prevOwn = i >= 2 ? p.clocks[i - 2] : tc ? +tc[1] : undefined;
      plies.push({
        san: m.san, uci, fen: pos[i + 1].fen, ev, win: winPct(ev), lines: next, loss, acc: lossAcc(loss), cls, tags,
        phase: hm <= 26 ? 'end' : i < 20 ? 'opening' : 'middle',
        clock: own, spent: own !== undefined && prevOwn !== undefined ? Math.max(0, prevOwn - own + (tc?.[2] ? +tc[2] : 0)) : undefined,
      });
    });
    return {
      id: game.id, v: VERSION, at: Date.now(), start: p.start, first: { ev: evOf(0), win: winPct(evOf(0)), lines: res[0]?.lines ?? [] },
      plies, acc: { w: accOf(plies, p.moves[0].color as Color, 'w'), b: accOf(plies, p.moves[0].color as Color, 'b') }, opening, book: last,
    };
  };
  o.onDraft?.(build());
  // secondo passaggio, più profondo, solo dove conta
  const again = new Set<number>();
  p.moves.forEach((m, i) => {
    const c = m.color as Color;
    if (forSide(winPct(evOf(i)), c) - forSide(winPct(evOf(i + 1)), c) > 4) again.add(i).add(i + 1);
  });
  await Promise.all([...again].map((i) => run(i, n2)));
  return build();
}

function inCheckNow(fen: string) {
  return new Chess(fen).inCheck();
}

// ---------------------------------------------------------------- comodità

export const moverOf = (a: Analysis, i: number): Color => ((a.start.split(' ')[1] === 'w') === (i % 2 === 0) ? 'w' : 'b');
export const fenAt = (a: Analysis, ply: number) => (ply <= 0 ? a.start : a.plies[ply - 1].fen);
export const linesAt = (a: Analysis, ply: number) => (ply <= 0 ? a.first.lines : a.plies[ply - 1].lines);
export const winAt = (a: Analysis, ply: number) => (ply <= 0 ? a.first.win : a.plies[ply - 1].win);
export const evAt = (a: Analysis, ply: number) => (ply <= 0 ? a.first.ev : a.plies[ply - 1].ev);
export const moveNo = (a: Analysis, i: number) => {
  const n0 = +(a.start.split(' ')[5] ?? 1), off = a.start.split(' ')[1] === 'b' ? 1 : 0;
  return n0 + Math.floor((i + off) / 2);
};

/** La mossa più "umana" tra quelle quasi equivalenti alla migliore. */
export function humanMove(fen: string, lines: Line[], c: Color, played = ''): { line: Line; simple: boolean } | null {
  if (!lines.length) return null;
  const A = parseBoard(fen), top = forSide(winPct(lines[0].ev), c);
  const score = (l: Line) => {
    const san = sanOf(fen, l.pv[0]);
    const g = meritOf(A, l.pv[0], l.ev, c, false, san);
    return { mate: 9, free: 6, fork: 5, saves: 5, covers: 4, promo: 6, castle: 5, 'stops-mate': 5, develops: 4, pin: 3, check: 2, none: 0 }[g.t];
  };
  if (lines[0].ev.mate !== undefined) return { line: lines[0], simple: false };
  const base = score(lines[0]);
  let pick = lines[0], s = base;
  for (const l of lines.slice(1)) if (l.pv[0] !== played && top - forSide(winPct(l.ev), c) <= 3.5 && score(l) >= s + 3) (pick = l), (s = score(l));
  return { line: pick, simple: pick !== lines[0] };
}

export function sanOf(fen: string, uci: string): string {
  try {
    return new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] ?? 'q' }).san;
  } catch {
    return uci;
  }
}
export { apply, legalCapture };
