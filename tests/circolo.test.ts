import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { sqIdx } from '../src/core/board';
import { BOTS, oddsFen, strength, think } from '../src/core/bots';
import type { Analyst } from '../src/core/engine';
import { gameFromPgn, parsePgn } from '../src/core/game';
import { byType, howName, streak } from '../src/core/progress';
import { ofDay, pick, puzzles, rate, readDay, rushRating, THEMES, themesOf } from '../src/core/puzzles';
import { makeSolo, soloMove, soloOk, boardFen } from '../src/core/solo';
import { LESSONS } from '../src/data/lessons';
import { CLASSICS } from '../src/data/masters';
import { DRILLS, STUDIES } from '../src/data/study';

const mv = (c: Chess, u: string) => c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

describe('contenuti', () => {
  it('ogni passo delle lezioni ha mosse legali', () => {
    for (const l of LESSONS) for (const s of l.steps) for (const u of s.ok) expect(() => mv(new Chess(s.fen), u), l.id + ' ' + u).not.toThrow();
  });
  it('quando la lezione dice «matto» è davvero matto', () => {
    for (const l of LESSONS) for (const s of l.steps) if (/^Matto|è matto|È già matto/.test(s.yes)) for (const u of s.ok) { const c = new Chess(s.fen); mv(c, u); expect(c.isCheckmate(), l.id + ' ' + u).toBe(true); }
  });
  it('i temi collegati alle lezioni esistono', () => LESSONS.forEach((l) => l.theme && expect(THEMES.some((t) => t.key === l.theme), l.theme).toBe(true)));
  it('le partite celebri si rigiocano fino in fondo', () => {
    for (const g of CLASSICS) { const c = new Chess(); c.loadPgn(g.moves); expect(c.history().length).toBeGreaterThan(20); if (g.moves.endsWith('#')) expect(c.isCheckmate(), g.id).toBe(true); }
  });
  it('aperture e posizioni sono valide', () => {
    for (const s of STUDIES) { const c = new Chess(); s.line.split(' ').forEach((m) => c.move(m)); expect(c.history().length).toBeGreaterThan(8); }
    for (const d of DRILLS) expect(new Chess(d.fen).turn()).toBe(d.me);
  });
});
describe('problemi', () => {
  it('sono ordinati, con temi e soluzioni legali', () => {
    const xs = puzzles();
    expect(xs.length).toBeGreaterThan(10000);
    for (let i = 0; i < xs.length; i += 97) { const c = new Chess(xs[i].fen); xs[i].moves.forEach((u) => mv(c, u)); expect(themesOf(xs[i]).length).toBeGreaterThan(0); if (i) expect(xs[i].rating).toBeGreaterThanOrEqual(xs[i - 97].rating); }
  });
  it('sceglie vicino al punteggio e non ripete', () => {
    const p = pick(700, new Set());
    expect(Math.abs(p.rating - 700)).toBeLessThanOrEqual(60);
    for (const t of THEMES) expect(themesOf(pick(600, new Set(), t.key)).map((x) => x.key)).toContain(t.key);
    expect(ofDay('2026-12-29').id).toBe(ofDay('2026-12-29').id);
  });
  it('il punteggio sale se risolvi e scende se sbagli', () => {
    expect(rate(600, 20, 800, true) - 600).toBeGreaterThan(rate(600, 20, 400, true) - 600);
    expect(rate(600, 20, 600, false)).toBeLessThan(600);
    expect(rushRating(20)).toBeGreaterThan(rushRating(2));
  });
});
describe('gioco', () => {
  it('più il livello è alto, più vede e meno si distrae', () => {
    for (let e = 300; e <= 2000; e += 100) { expect(strength(e).nodes).toBeGreaterThan(strength(e - 100).nodes); expect(strength(e).slip).toBeLessThan(strength(e - 100).slip); }
  });
  it('ogni socio risponde sempre con una mossa legale', async () => {
    const eng: Analyst = { go: async (fen) => ({ fen, depth: 1, lines: new Chess(fen).moves({ verbose: true }).slice(0, 5).map((m) => ({ pv: [m.from + m.to + (m.promotion ?? '')], ev: { cp: Math.round(rnd() * 200) } })) }) };
    for (const b of BOTS) { const c = new Chess(); for (let i = 0; i < 40 && !c.isGameOver(); i++) mv(c, (await think(c.fen(), b.elo, b.style, eng, i, rnd))!); expect(c.history().length).toBeGreaterThan(4); }
  });
  it('il vantaggio toglie il pezzo all’avversario', () => {
    for (const o of ['n', 'r', 'q']) for (const me of ['w', 'b'] as const) { const f = oddsFen(o, me)!, c = new Chess(f), n = (k: string) => c.board().flat().filter((p) => p?.color === k).length; expect(n(me)).toBe(16); expect(n(me === 'w' ? 'b' : 'w')).toBe(15); }
  });
  it('una partita con vantaggio si rilegge dal PGN', () => {
    const f = oddsFen('q', 'w')!, g = gameFromPgn(`[White "Io"]\n[Black "Ada"]\n[Result "1-0"]\n[SetUp "1"]\n[FEN "${f}"]\n\n1. e4 e5 2. Nf3 Nc6 1-0`, 'Io');
    expect(parsePgn(g.pgn).moves.length).toBe(4);
    expect(g.outcome).toBe('win');
  });
  it('il solitario ha sempre soluzione', () => {
    for (let i = 0; i < 60; i++) {
      const { b, way } = makeSolo(3 + (i % 6), rnd);
      let x = b, l = new Array(64).fill(2);
      for (const [f, t] of way) { expect(soloOk(x, l, f, t)).toBe(true); const r = soloMove(x, l, f, t); (x = r.b), (l = r.left); }
      expect(x.filter(Boolean).length).toBe(1);
    }
    expect(boardFen(new Array(64).fill('').map((_, i) => (i === sqIdx('e1') ? 'K' : '')))).toBe('8/8/8/8/8/8/8/4K3 w - - 0 1');
  });
});
describe('progressi', () => {
  it('conta i giorni di fila', () => {
    const now = new Date(2026, 11, 29);
    expect(streak(['2026-12-27', '2026-12-28', '2026-12-29'], now)).toBe(3);
    expect(streak(['2026-12-27', '2026-12-28'], now)).toBe(2);
    expect(streak(['2026-12-26'], now)).toBe(0);
  });
  it('legge come finisce una partita', () => { expect(howName('Mastersaso98 won by checkmate')).toBe('Matto'); expect(howName('X won on time')).toBe('Tempo'); expect(howName('X won by resignation')).toBe('Abbandono'); expect(howName('X won - game abandoned')).toBe('Partita lasciata'); expect(byType([])).toEqual([]); });
});
describe('problema del giorno', () => {
  const pgn = '[White "A"]\n[Black "B"]\n[Result "1-0"]\n[FEN "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1"]\n\n1. Rd8# 1-0', raw = { title: 'Prova', url: 'https://www.chess.com/daily/x', fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', publish_time: 1, pgn };
  it('legge il formato di chess.com: muove subito chi risolve', () => { const p = readDay(raw)!; expect(p.moves).toEqual(['', 'd1d8']); expect(p.name).toBe('Prova'); });
  it('se il formato cambia non si rompe', () => { expect(readDay({ ...raw, pgn: 'boh' })).toBeNull(); expect(readDay({} as never)).toBeNull(); });
});
