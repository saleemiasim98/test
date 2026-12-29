// Problemi: raccolta scelta dal database libero di Lichess (CC0), con punteggio, temi e serie.
import { Chess } from 'chess.js';
import raw from '../data/puzzles.txt?raw';
import { other, type Color } from './board';

export type Puzzle = { id: string; fen: string; moves: string[]; rating: number; themes: string; url?: string; name?: string };
/** Nome, spiegazione breve, gruppo. L'ordine è quello delle lettere nel file. */
export const THEMES: { key: string; name: string; what: string; group: 'Matti' | 'Attacco' | 'Difesa' | 'Finali' }[] = [
  ['mateIn1', 'Matto in uno', 'Uno scacco da cui non si esce.', 'Matti'], ['mateIn2', 'Matto in due', 'Prima costringi il re, poi chiudi.', 'Matti'], ['mateIn3', 'Matto in tre', 'Tre mosse tutte obbligate.', 'Matti'],
  ['backRankMate', 'Ultima traversa', 'Il re è chiuso dai suoi pedoni.', 'Matti'], ['smotheredMate', 'Matto soffocato', 'Il cavallo dà matto al re circondato dai suoi.', 'Matti'],
  ['hangingPiece', 'Pezzo indifeso', 'C’è qualcosa da prendere gratis.', 'Attacco'], ['fork', 'Forchetta', 'Un pezzo ne attacca due.', 'Attacco'], ['pin', 'Inchiodatura', 'Il pezzo non può muoversi: dietro c’è di meglio.', 'Attacco'],
  ['skewer', 'Infilata', 'Attacchi il pezzo grosso, si sposta, prendi quello dietro.', 'Attacco'], ['discoveredAttack', 'Attacco di scoperta', 'Un pezzo si toglie e quello dietro spara.', 'Attacco'], ['doubleCheck', 'Scacco doppio', 'Due scacchi insieme: il re deve muoversi per forza.', 'Attacco'],
  ['deflection', 'Deviazione', 'Allontani il difensore dal suo posto.', 'Attacco'], ['attraction', 'Adescamento', 'Attiri un pezzo dove ti serve.', 'Attacco'], ['capturingDefender', 'Togliere il difensore', 'Mangi chi difende, poi quello che difendeva.', 'Attacco'],
  ['trappedPiece', 'Pezzo in trappola', 'Non ha più case dove andare.', 'Attacco'], ['sacrifice', 'Sacrificio', 'Dai qualcosa per avere di più.', 'Attacco'], ['defensiveMove', 'Mossa di difesa', 'Una sola mossa tiene in piedi tutto.', 'Difesa'],
  ['exposedKing', 'Re scoperto', 'Pochi difensori intorno al re.', 'Attacco'], ['advancedPawn', 'Pedone avanzato', 'A un passo dalla promozione.', 'Finali'], ['promotion', 'Promozione', 'Il pedone diventa donna.', 'Finali'],
  ['pawnEndgame', 'Finale di pedoni', 'Solo re e pedoni.', 'Finali'], ['rookEndgame', 'Finale di torri', 'Il finale che capita più spesso.', 'Finali'], ['kingsideAttack', 'Attacco all’arrocco', 'Tutti i pezzi verso il re.', 'Attacco'],
  ['intermezzo', 'Mossa intermedia', 'Prima di riprendere, qualcosa di più forte.', 'Difesa'], ['quietMove', 'Mossa silenziosa', 'Né scacco né presa, eppure decide.', 'Difesa'], ['xRayAttack', 'Attacco ai raggi X', 'Un pezzo agisce attraverso un altro.', 'Attacco'], ['opening', 'In apertura', 'Colpi delle prime mosse.', 'Difesa'],
].map(([key, name, what, group]) => ({ key, name, what, group }) as never);
const L = 'abcdefghijklmnopqrstuvwxyzA';
export const letterOf = (key: string) => L[THEMES.findIndex((t) => t.key === key)] ?? '';
export const themesOf = (p: Puzzle) => [...p.themes].map((c) => THEMES[L.indexOf(c)]).filter(Boolean);

let all: Puzzle[] | null = null;
/** Ordinati per difficoltà. Si leggono alla prima richiesta. */
export function puzzles(): Puzzle[] {
  return (all ??= raw.trim().split('\n').map((l) => { const [f, m, r, t, id] = l.split('|'); return { id, fen: f + ' 0 1', moves: m.split(' '), rating: +r, themes: t }; }).sort((a, b) => a.rating - b.rating));
}
export const solver = (p: Puzzle): Color => other(p.fen.split(' ')[1] as Color);
const from = (r: number) => { const xs = puzzles(); let a = 0, b = xs.length; while (a < b) { const m = (a + b) >> 1; if (xs[m].rating < r) a = m + 1; else b = m; } return a; };

/** Un problema vicino al punteggio chiesto, non visto da poco. */
export function pick(rating: number, seen: Set<string>, theme = '', rnd = Math.random): Puzzle {
  const xs = puzzles(), t = theme && letterOf(theme);
  for (let w = 60; w < 4000; w *= 2) {
    const pool = xs.slice(from(rating - w), from(rating + w + 1)).filter((p) => !seen.has(p.id) && (!t || p.themes.includes(t)));
    if (pool.length >= 8 || (w > 1900 && pool.length)) return pool[Math.floor(rnd() * pool.length)];
  }
  const pool = xs.filter((p) => !t || p.themes.includes(t));
  return pool[Math.floor(rnd() * pool.length)];
}
/** Il nostro problema del giorno: uguale per tutto il giorno. */
export function ofDay(day: string): Puzzle {
  let h = 7;
  for (const c of day) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const xs = puzzles().slice(from(700), from(1300));
  return xs[h % xs.length];
}
/** Quello di chess.com, dalla sua API pubblica. Null se la rete non c'è o il formato non torna. */
let asked: Promise<Puzzle | null> | null = null;
export const chesscomDay = () => (asked ??= fetchDay());
async function fetchDay(): Promise<Puzzle | null> {
  try {
    const r = await fetch('https://api.chess.com/pub/puzzle');
    if (!r.ok) return null;
    return readDay((await r.json()) as Raw);
  } catch { return null; }
}
type Raw = { title: string; url: string; fen: string; pgn: string; publish_time: number };
export function readDay(j: Raw): Puzzle | null {
  try {
    const c = new Chess();
    c.loadPgn(j.pgn.replace(/\r/g, ''));
    const ms = c.history({ verbose: true });
    if (!ms.length || ms[0].before.split(' ')[0] !== j.fen.split(' ')[0]) return null;
    // qui la prima mossa è già di chi risolve: si segna con una mossa vuota
    return { id: 'cc' + j.publish_time, fen: ms[0].before, moves: ['', ...ms.map((m) => m.from + m.to + (m.promotion ?? ''))], rating: 0, themes: '', url: j.url, name: j.title };
  } catch { return null; }
}

/** Punteggio dopo un problema, come negli scacchi: battere uno più forte vale di più. */
export function rate(r: number, n: number, puzzle: number, ok: boolean): number {
  const k = n < 12 ? 48 : n < 40 ? 36 : 22, e = 1 / (1 + 10 ** ((puzzle - r) / 400));
  return Math.max(100, Math.round(r + k * ((ok ? 1 : 0) - e)));
}
/** Difficoltà nella raffica: parte facile e sale. */
export const rushRating = (n: number) => Math.min(2150, 420 + n * 38 + Math.max(0, n - 12) * 22);
