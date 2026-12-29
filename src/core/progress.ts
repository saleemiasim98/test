// Numeri veri sul giocatore: risultati per tipo di partita, come finiscono, serie di giorni, traguardi.
import type { Game } from './game';
import type { Item } from './coach';
import { moverOf } from './game';
import { LESSONS } from '../data/lessons';

export const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** Giorni di fila con almeno un'attività. Se oggi non hai ancora fatto niente la serie di ieri vale ancora. */
export function streak(days: string[], now = new Date()): number {
  const s = new Set(days), d = new Date(now);
  if (!s.has(localDay(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (s.has(localDay(d))) (n++, d.setDate(d.getDate() - 1));
  return n;
}
export const TYPES: Record<string, string> = { bullet: 'Bullet', blitz: 'Blitz', rapid: 'Rapid', daily: 'Giornaliere' };
export type Row = { type: string; n: number; w: number; d: number; l: number; now: number | null; best: number | null };
export function byType(games: Game[]): Row[] {
  return Object.keys(TYPES).map((t) => {
    const g = games.filter((x) => x.timeClass === t && x.outcome), r = g.filter((x) => x.rated).map((x) => (x.me === 'w' ? x.wr : x.br)).filter((x): x is number => !!x), c = (o: string) => g.filter((x) => x.outcome === o).length;
    return { type: t, n: g.length, w: c('win'), d: c('draw'), l: c('loss'), now: r[0] ?? null, best: r.length ? Math.max(...r) : null };
  }).filter((r) => r.n);
}
const HOW: [RegExp, string][] = [[/checkmate|checkmated|matto/i, 'Matto'], [/resign|abbandon/i, 'Abbandono'], [/time|tempo/i, 'Tempo'], [/abandon/i, 'Partita lasciata'], [/stalemate|stallo/i, 'Stallo'], [/repetition|agree|insufficient|50|material|ripetizione|accordo/i, 'Patta']];
export const howName = (how = '') => HOW.find(([r]) => r.test(how))?.[1] ?? 'Altro';
export function endings(games: Game[]): { name: string; win: number; loss: number }[] {
  const m = new Map<string, { name: string; win: number; loss: number }>();
  for (const g of games) {
    if (g.outcome !== 'win' && g.outcome !== 'loss') continue;
    const name = howName(g.how), x = m.get(name) ?? { name, win: 0, loss: 0 };
    x[g.outcome]++;
    m.set(name, x);
  }
  return [...m.values()].sort((a, b) => b.win + b.loss - a.win - a.loss);
}
/** Pezzi lasciati in presa e occasioni non viste, a partita. */
export function handouts(items: Item[]) {
  let given = 0, n = 0, missed = 0;
  for (const { g, a } of items) {
    if (!g.me) continue;
    n++;
    a.plies.forEach((p, i) => {
      if (moverOf(a, i) === g.me) { if (p.tags.some((t) => ['enprise', 'ignored', 'undefended', 'poison', 'opened'].includes(t)) && p.loss > 8) given++; if (p.tags.includes('miss-free')) missed++; }
    });
  }
  return n ? { n, given: given / n, missed: missed / n } : null;
}

export type Facts = { games: Game[]; items: Item[]; solved: number; rush: number; days: number; lessons: number; bots: string[]; masters: number; vision: number; drills: number };
export type Medal = { id: string; name: string; what: string; at: number; goal: number };
export function medals(f: Facts): Medal[] {
  const wins = f.games.filter((g) => g.outcome === 'win').length, top = Math.max(0, ...f.items.filter((i) => i.g.me).map((i) => i.a.acc[i.g.me!])), clean = f.items.filter(({ g, a }) => g.me && a.plies.length > 40 && !a.plies.some((p, i) => moverOf(a, i) === g.me && p.cls === 'blunder')).length;
  const gem = f.items.reduce((s, { g, a }) => s + a.plies.filter((p, i) => moverOf(a, i) === g.me && p.cls === 'brilliant').length, 0);
  return [
    { id: 'rev10', name: 'Dieci revisioni', what: 'Partite analizzate', at: f.items.length, goal: 10 }, { id: 'rev50', name: 'Archivio vivo', what: 'Partite analizzate', at: f.items.length, goal: 50 },
    { id: 'win50', name: 'Cinquanta vittorie', what: 'Su chess.com', at: wins, goal: 50 }, { id: 'acc', name: 'Mano ferma', what: 'Una partita con precisione 90%', at: Math.floor(top), goal: 90 },
    { id: 'clean', name: 'Tasche chiuse', what: 'Partite lunghe senza errori gravissimi', at: clean, goal: 5 }, { id: 'gem', name: 'Gioielliere', what: 'Mosse geniali', at: gem, goal: 3 },
    { id: 'p50', name: 'Cinquanta problemi', what: 'Problemi risolti', at: f.solved, goal: 50 }, { id: 'p500', name: 'Cinquecento problemi', what: 'Problemi risolti', at: f.solved, goal: 500 },
    { id: 'rush', name: 'Raffica da 15', what: 'Migliore raffica', at: f.rush, goal: 15 }, { id: 'days', name: 'Una settimana intera', what: 'Giorni di fila', at: f.days, goal: 7 },
    { id: 'less', name: 'Le basi, tutte', what: 'Lezioni finite', at: f.lessons, goal: LESSONS.length }, { id: 'fix', name: 'Errori imparati', what: 'Tuoi errori corretti e ricordati', at: f.drills, goal: 20 },
    { id: 'club', name: 'Socio del circolo', what: 'Avversari diversi battuti', at: new Set(f.bots).size, goal: 5 }, { id: 'eye', name: 'Bussola', what: 'Case trovate in 30 secondi', at: f.vision, goal: 20 },
    { id: 'mast', name: 'Alla scuola dei maestri', what: 'Partite celebri giocate', at: f.masters, goal: 5 },
  ];
}
