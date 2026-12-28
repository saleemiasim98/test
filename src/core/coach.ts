// L'istruttore: abitudini, stile, momento giusto per giocare, esercizi.
import { colorOf, hanging, inCheck, other, parseBoard, turnOf, val, type Color } from './board';
import { evAt, fenAt, forSide, isSerious, linesAt, moveNo, moverOf, winAt, winPct, type Analysis, type Game, type Phase, type Tag } from './game';

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const mean = (xs: number[]) => (xs.length ? sum(xs) / xs.length : 0);
const pts = (g: Game) => (g.outcome === 'win' ? 1 : g.outcome === 'draw' ? 0.5 : 0);
export type Rate = { n: number; score: number };
const rate = (gs: Game[]): Rate => ({ n: gs.length, score: mean(gs.map(pts)) });
export const myRating = (g: Game) => (g.me === 'w' ? g.wr : g.br);
export const foeName = (g: Game) => (g.me === 'b' ? g.white : g.black);

// ---------------------------------------------------------------- testa e orologio

export const SLOTS = [
  { id: 'notte', name: 'Notte', hours: '23–6', has: (h: number) => h >= 23 || h < 6 },
  { id: 'mattina', name: 'Mattina', hours: '6–12', has: (h: number) => h >= 6 && h < 12 },
  { id: 'pomeriggio', name: 'Pomeriggio', hours: '12–18', has: (h: number) => h >= 12 && h < 18 },
  { id: 'sera', name: 'Sera', hours: '18–23', has: (h: number) => h >= 18 && h < 23 },
];
const slotOf = (sec: number) => SLOTS.find((s) => s.has(new Date(sec * 1000).getHours()))!;
const GAP = 3600; // un'ora di pausa chiude la sessione

export type Mood = {
  all: Rate; slots: { name: string; hours: string; r: Rate }[]; calm: Rate; tilt: Rate; tiltPoints: number; tiltGames: number;
  streak: number; lastEnd: number; white: Rate; black: Rate; rating: { at: number; r: number }[]; mainClass: string; longest: number;
};
export function mood(games: Game[]): Mood | null {
  const live = games.filter((g) => g.me && g.outcome && g.end && g.timeClass !== 'daily').sort((a, b) => a.end - b.end);
  if (!live.length) return null;
  const count: Record<string, number> = {};
  live.forEach((g) => (count[g.timeClass] = (count[g.timeClass] ?? 0) + 1));
  const mainClass = Object.entries(count).sort((a, b) => b[1] - a[1])[0][0];
  const calm: Game[] = [], tilt: Game[] = [];
  let run = 0, prev: Game | null = null, tiltPoints = 0, len = 0, longest = 0;
  const lastRating: Record<string, number> = {};
  for (const g of live) {
    if (!prev || g.end - prev.end > GAP) (run = 0), (len = 0);
    longest = Math.max(longest, ++len);
    (run >= 2 ? tilt : calm).push(g);
    const r = myRating(g);
    if (r && g.rated) {
      if (run >= 2 && lastRating[g.timeClass]) tiltPoints += r - lastRating[g.timeClass];
      lastRating[g.timeClass] = r;
    }
    run = g.outcome === 'loss' ? run + 1 : 0;
    prev = g;
  }
  return {
    all: rate(live), slots: SLOTS.map((s) => ({ name: s.name, hours: s.hours, r: rate(live.filter((g) => slotOf(g.end) === s)) })),
    calm: rate(calm), tilt: rate(tilt), tiltPoints, tiltGames: tilt.length, streak: run, lastEnd: prev!.end,
    white: rate(live.filter((g) => g.me === 'w')), black: rate(live.filter((g) => g.me === 'b')),
    rating: live.filter((g) => g.timeClass === mainClass && myRating(g)).map((g) => ({ at: g.end, r: myRating(g)! })), mainClass, longest,
  };
}

export const pc = (x: number) => Math.round(x * 100) + '%';
/** Percentuale con l'articolo giusto: il 40%, lo 0%, l'80%. */
const vowel = (n: number) => n === 8 || n === 11 || (n >= 80 && n < 90);
export const ilPc = (x: number) => { const n = Math.round(x * 100); return (n === 0 ? 'lo ' : vowel(n) ? "l'" : 'il ') + n + '%'; };
export const nelPc = (x: number) => { const n = Math.round(x * 100); return (n === 0 ? 'nello ' : vowel(n) ? "nell'" : 'nel ') + n + '%'; };
export type Light = { color: 'red' | 'yellow' | 'green'; title: string; why: string };
/** Conviene giocare adesso? Risponde solo con i numeri di chi chiede. */
export function light(m: Mood, now = Date.now() / 1000): Light {
  const fresh = now - m.lastEnd < GAP, slot = slotOf(now), here = m.slots.find((s) => s.name === slot.name)!.r;
  const tiltKnown = m.tilt.n >= 8 && m.calm.n >= 8 && m.calm.score - m.tilt.score > 0.05;
  if (fresh && m.streak >= 2)
    return {
      color: 'red', title: `${m.streak} sconfitte di fila: adesso stacca`,
      why: tiltKnown ? `Dopo due sconfitte di fila raccogli ${ilPc(m.tilt.score)} dei punti. Quando sei fresco, ${ilPc(m.calm.score)}.` : 'Dopo due sconfitte di fila si gioca per rifarsi, non per giocare bene. Un’ora di pausa e riparti pulito.',
    };
  if (here.n >= 12 && m.all.score - here.score >= 0.08)
    return { color: 'yellow', title: `${slot.name}: non è la tua ora migliore`, why: `Tra le ${slot.hours} raccogli ${ilPc(here.score)} dei punti (${here.n} partite), contro ${ilPc(m.all.score)} in totale. Meglio un allenamento.` };
  if (fresh && m.streak === 1) return { color: 'yellow', title: 'Hai appena perso: prima guardala', why: 'Rivedi quella partita, poi gioca la prossima. Se perdi anche quella, fermati.' };
  const best = [...m.slots].filter((s) => s.r.n >= 12).sort((a, b) => b.r.score - a.r.score)[0];
  return {
    color: 'green', title: 'Via libera, puoi giocare',
    why: best?.name === slot.name && best.r.score > m.all.score + 0.03 ? `Questa è la fascia in cui rendi di più: ${pc(best.r.score)} dei punti.` : 'Nessun segnale contrario nelle tue ultime partite.',
  };
}

// ---------------------------------------------------------------- abitudini

export type Ref = { game: string; ply: number };
export type Habit = { tag: Tag; n: number; games: number; cost: number; refs: Ref[]; trend: number | null };
export type Item = { g: Game; a: Analysis };

const MAIN: Tag[] = ['enprise', 'ignored', 'opened', 'undefended', 'poison', 'fork', 'pin', 'mate', 'seq', 'stalemate', 'miss-mate', 'miss-free', 'miss-fork'];
export function habits(items: Item[]): Habit[] {
  const sorted = [...items].sort((x, y) => x.g.end - y.g.end), half = Math.floor(sorted.length / 2);
  const map = new Map<Tag, Habit & { per: number[] }>();
  sorted.forEach(({ g, a }, gi) =>
    a.plies.forEach((p, i) => {
      if (moverOf(a, i) !== g.me || !isSerious(p.cls)) return;
      const tag = p.tags.find((t) => MAIN.includes(t));
      if (!tag) return;
      const h = map.get(tag) ?? { tag, n: 0, games: 0, cost: 0, refs: [], trend: null, per: sorted.map(() => 0) };
      h.n++;
      h.cost += p.loss;
      if (!h.per[gi]++) h.games++;
      h.refs.push({ game: g.id, ply: i + 1 });
      map.set(tag, h);
    }),
  );
  return [...map.values()]
    .map((h) => ({ ...h, refs: h.refs.reverse(), trend: sorted.length >= 12 && h.n >= 5 ? mean(h.per.slice(half)) / Math.max(0.02, mean(h.per.slice(0, half))) - 1 : null }))
    .sort((a, b) => b.cost - a.cost);
}

/** Lo stesso errore, nelle altre partite. */
export function twins(items: Item[], tag: Tag, except: Ref): Ref[] {
  return habits(items).find((h) => h.tag === tag)?.refs.filter((r) => !(r.game === except.game && r.ply === except.ply)) ?? [];
}

// ---------------------------------------------------------------- profilo

export type Axis = { name: string; low: string; high: string; at: number; fact: string };
export type Profile = {
  n: number; acc: number; phase: { p: Phase; name: string; acc: number; n: number }[]; axes: Axis[]; type: { name: string; text: string };
  lost: { n: number; gift: number; refs: Ref[] }; won: { n: number; kept: number; refs: Ref[] }; saved: { n: number; done: number };
  openings: { name: string; me: Color; r: Rate; at10: number }[]; accSeries: { at: number; acc: number; id: string }[];
};
const clamp = (x: number, a: number, b: number) => Math.max(0, Math.min(1, (x - a) / (b - a)));

export function profile(items: Item[]): Profile | null {
  if (items.length < 3) return null;
  const ph: Record<Phase, number[]> = { opening: [], middle: [], end: [] };
  let act = 0, moves = 0, castled = 0, castleAt = 0, queen = 0, long = 0;
  const secs: number[] = [], lost = { n: 0, gift: 0, refs: [] as Ref[] }, won = { n: 0, kept: 0, refs: [] as Ref[] }, saved = { n: 0, done: 0 };
  const ops = new Map<string, { name: string; me: Color; gs: Game[]; w: number[] }>();
  for (const { g, a } of items) {
    const me = g.me!, n = a.plies.length;
    let k = 0, c = false, q = false, hi = 0, lo = 100, hiAt = 0;
    a.plies.forEach((p, i) => {
      const w = forSide(p.win, me);
      if (i > 8 && w > hi) (hi = w), (hiAt = i + 1);
      if (i > 8 && i < n - 1) lo = Math.min(lo, w);
      if (moverOf(a, i) !== me) return;
      k++;
      const w0 = forSide(winAt(a, i), me);
      // a partita già decisa ogni mossa sembra perfetta: non conta
      if (p.cls !== 'forced' && w0 > 4 && w0 < 96) ph[p.phase].push(p.acc);
      moves++;
      if (/[x+]/.test(p.san)) act++;
      if (p.san.startsWith('O-O') && !c) (c = true), castled++, (castleAt += k);
      if (k <= 5 && p.san[0] === 'Q') q = true;
      if (p.spent !== undefined && k > 3) secs.push(p.spent);
    });
    if (n >= 20) long++;
    if (q) queen++;
    if (g.outcome === 'loss') {
      lost.n++;
      // la svista che ha deciso: prima eri in partita, dopo non ci sei più tornato
      let j = n;
      while (j > 0 && forSide(winAt(a, j), me) <= 40) j--;
      if (j < n && moverOf(a, j) === me && forSide(winAt(a, j), me) >= 45 && a.plies[j].loss >= 12) lost.gift++, lost.refs.push({ game: g.id, ply: j + 1 });
    }
    if (hi >= 90) (won.n++, g.outcome === 'win' ? won.kept++ : won.refs.push({ game: g.id, ply: hiAt }));
    if (lo <= 12) (saved.n++, g.outcome !== 'loss' && saved.done++);
    if (a.opening) {
      const key = a.opening.family + me, o = ops.get(key) ?? { name: a.opening.family, me, gs: [], w: [] };
      o.gs.push(g);
      o.w.push(forSide(winAt(a, Math.min(n, 20)), me));
      ops.set(key, o);
    }
  }
  const N = items.length, aggr = act / Math.max(1, moves), med = secs.length ? [...secs].sort((x, y) => x - y)[secs.length >> 1] : null;
  const cr = castled / N, qr = queen / N, keep = won.n ? won.kept / won.n : 1, back = saved.n ? saved.done / saved.n : 0;
  const axes: Axis[] = [
    { name: 'Contatto', low: 'Manovra', high: 'Attacca', at: clamp(aggr, 0.18, 0.42), fact: `${Math.round(aggr * 100)} mosse su 100 sono scacchi o prese` },
    { name: 'Re', low: 'Al centro', high: 'Al sicuro', at: cr, fact: castled ? `arrocchi ${nelPc(cr)} delle partite, in media alla mossa ${Math.round(castleAt / castled)}` : 'non arrocchi quasi mai' },
    { name: 'Donna', low: 'Esce presto', high: 'Aspetta', at: 1 - qr, fact: `esce nelle prime 5 mosse ${nelPc(qr)} delle partite` },
    ...(med !== null ? [{ name: 'Ritmo', low: 'Istinto', high: 'Calcolo', at: clamp(med, 2, 15), fact: `di solito pensi ${Math.round(med)} secondi per mossa` }] : []),
    ...(won.n >= 3 ? [{ name: 'Chiusura', low: 'Lascia scappare', high: 'Chiude', at: keep, fact: `quando stai vincendo, vinci davvero ${won.kept} volte su ${won.n}` }] : []),
    ...(saved.n >= 3 ? [{ name: 'Rimonta', low: 'Cede', high: 'Lotta', at: clamp(back, 0, 0.5), fact: `quando sei quasi perso, ti salvi ${saved.done} volte su ${saved.n}` }] : []),
  ];
  const type =
    saved.n >= 3 && back >= 0.3 ? { name: 'Il combattente', text: 'Da sotto diventi pericoloso: gli avversari pensano di aver vinto e tu li punisci. Ora serve finire sotto meno spesso.' }
    : qr >= 0.45 ? { name: 'Il solista', text: 'Mandi avanti la donna mentre gli altri pezzi dormono. Quando funziona è bellissimo, ma falla uscire dopo cavalli e alfieri.' }
    : aggr >= 0.33 ? { name: "L'assaltatore", text: 'Cerchi sempre il contatto: scacchi, prese, minacce. Il tuo salto di qualità è controllare chi riprende prima di colpire.' }
    : won.n >= 4 && keep < 0.65 ? { name: 'Il generoso', text: 'Arrivi spesso in posizione vinta e poi la restituisci. Il tuo tesoro è tutto nei finali.' }
    : cr >= 0.7 ? { name: 'Il costruttore', text: 'Sviluppi, arrocchi, metti ordine. Ora impara a colpire quando l’avversario sbaglia.' }
    : { name: "L'esploratore", text: 'Provi strade diverse in ogni partita. Un’impostazione fissa ti farebbe risparmiare energie per il resto.' };
  return {
    n: N, acc: mean(items.map(({ g, a }) => a.acc[g.me!])),
    phase: ([['opening', 'Apertura'], ['middle', 'Mediogioco'], ['end', 'Finale']] as [Phase, string][]).map(([p, name]) => ({ p, name, acc: mean(ph[p]), n: ph[p].length })),
    axes, type, lost, won, saved,
    openings: [...ops.values()].map((o) => ({ name: o.name, me: o.me, r: rate(o.gs), at10: mean(o.w) })).sort((a, b) => b.r.n - a.r.n),
    accSeries: items.map(({ g, a }) => ({ at: g.end, acc: a.acc[g.me!], id: g.id })).sort((a, b) => a.at - b.at),
  };
}

// ---------------------------------------------------------------- esercizi

export type Drill = { id: string; ref: Ref; fen: string; me: Color; best: string; ok: string[]; pv: string[]; played: string; tags: Tag[]; mate: number | null; foe: string; no: number; at: number; loss: number };
export function drills(items: Item[]): Drill[] {
  const out: Drill[] = [];
  for (const { g, a } of items)
    a.plies.forEach((p, i) => {
      if (moverOf(a, i) !== g.me || !isSerious(p.cls) || !p.tags.length) return;
      const ls = linesAt(a, i), b = ls[0];
      if (!b) return;
      const w = forSide(winPct(b.ev), g.me!), ok = ls.filter((l) => w - forSide(winPct(l.ev), g.me!) <= 4).map((l) => l.pv[0]);
      // una domanda deve avere una risposta: niente posizioni dove va bene tutto o già perse
      if (w < 35 || ok.length > 2 || ok.includes(p.uci)) return;
      const ev = evAt(a, i), mate = ev.mate !== undefined && ev.cp > 0 === (g.me === 'w') ? Math.abs(ev.mate) : null;
      if (mate && mate > 4) return;
      out.push({ id: `${g.id}-${i + 1}`, ref: { game: g.id, ply: i + 1 }, fen: fenAt(a, i), me: g.me!, best: b.pv[0], ok, pv: b.pv, played: p.san, tags: p.tags, mate, foe: foeName(g), no: moveNo(a, i), at: g.end, loss: p.loss });
    });
  return out;
}

export type EyePos = { fen: string; targets: { sq: number; by: number }[]; ref: Ref };
/** Posizioni vere in cui 1-4 pezzi (di qualsiasi colore) si possono prendere guadagnandoci. */
export function eyePositions(items: Item[]): EyePos[] {
  const out: EyePos[] = [];
  for (const { g, a } of items)
    a.plies.forEach((p, i) => {
      if (i < 7 || !p.lines.length) return;
      const b = parseBoard(p.fen);
      if (inCheck(b, 'w') || inCheck(b, 'b')) return;
      const t = [...hanging(b, 'w', 2), ...hanging(b, 'b', 2)].filter((h) => val(h.piece) >= 3);
      if (t.length >= 1 && t.length <= 4) out.push({ fen: p.fen, targets: t.map((h) => ({ sq: h.sq, by: h.by })), ref: { game: g.id, ply: i + 1 } });
    });
  return out;
}

export type Unfinished = { ref: Ref; fen: string; me: Color; foe: string; at: number; no: number };
/** Posizioni vinte e non vinte: il momento migliore da cui riprovare a chiudere. */
export function unfinished(items: Item[]): Unfinished[] {
  const out: Unfinished[] = [];
  for (const { g, a } of items) {
    if (g.outcome === 'win' || !g.me) continue;
    let best = -1, top = 88;
    a.plies.forEach((p, i) => {
      const w = forSide(p.win, g.me!);
      if (i > 10 && turnOf(p.fen) === g.me && p.lines.length && w >= top) (best = i + 1), (top = w);
    });
    if (best > 0) out.push({ ref: { game: g.id, ply: best }, fen: fenAt(a, best), me: g.me, foe: foeName(g), at: g.end, no: moveNo(a, best) });
  }
  return out.sort((x, y) => y.at - x.at);
}

/** Finali di base, con pezzi in case sempre diverse. */
export const BASICS = [
  { id: 'QK', name: 'Re e donna', pieces: 'KQ', tip: 'Chiudi il re in un riquadro con la donna, poi avvicina il tuo re. La donna da sola non dà matto.' },
  { id: 'RK', name: 'Re e torre', pieces: 'KR', tip: 'La torre fa da muro. Porta il tuo re di fronte al suo, poi scacco dalla torre: il muro avanza di una riga.' },
  { id: 'RRK', name: 'Due torri', pieces: 'KRR', tip: 'Una torre blocca una riga, l’altra dà scacco su quella dopo. A turno, come una scala.' },
  { id: 'PK', name: 'Re e pedone', pieces: 'KP', tip: 'Il re va davanti al pedone, non dietro. Prima fai strada, poi spingi.' },
];
export function basicFen(pieces: string): string {
  for (;;) {
    const b: string[] = new Array(64).fill('');
    const free = (ok: (i: number) => boolean) => {
      let i: number;
      do i = Math.floor(Math.random() * 64);
      while (b[i] || !ok(i));
      return i;
    };
    const mid = (i: number) => i >> 3 >= 2 && i >> 3 <= 5 && (i & 7) >= 2 && (i & 7) <= 5;
    if (pieces === 'KP') {
      // posizione vinta: re davanti al pedone in opposizione favorevole
      const f = 2 + Math.floor(Math.random() * 4);
      b[2 * 8 + f] = 'K'; b[3 * 8 + f] = 'P'; b[0 * 8 + f] = 'k';
    } else {
      b[free(mid)] = 'k';
      for (const p of pieces) b[free(() => true)] = p;
    }
    if (inCheck(b, 'b') || inCheck(b, 'w') || hanging(b, 'w').length) continue;
    const k = b.indexOf('k'), K = b.indexOf('K');
    if (Math.max(Math.abs((k >> 3) - (K >> 3)), Math.abs((k & 7) - (K & 7))) < 2) continue;
    const rows = [];
    for (let r = 0; r < 8; r++) {
      let s = '', e = 0;
      for (let c = 0; c < 8; c++) {
        const p = b[r * 8 + c];
        if (!p) e++;
        else (s += (e || '') + p), (e = 0);
      }
      rows.push(s + (e || ''));
    }
    return rows.join('/') + ' w - - 0 1';
  }
}
export { colorOf, other };

// ---------------------------------------------------------------- com'eri, come sei
export type Snapshot = { from: number; to: number; n: number; rating: number | null; acc: number; errors: number; gifts: number; castled: number };
function snap(xs: Item[]): Snapshot {
  let e = 0, gi = 0, c = 0;
  for (const { g, a } of xs) {
    a.plies.forEach((p, i) => {
      if (moverOf(a, i) !== g.me) return;
      if (isSerious(p.cls)) e++, p.tags.some((t) => t === 'enprise' || t === 'ignored' || t === 'poison' || t === 'opened' || t === 'undefended') && gi++;
    });
    if (a.plies.some((p, i) => moverOf(a, i) === g.me && p.san.startsWith('O-O'))) c++;
  }
  const r = xs.map((x) => myRating(x.g)).filter((x): x is number => !!x);
  return { from: xs[0].g.end, to: xs[xs.length - 1].g.end, n: xs.length, rating: r.length ? Math.round(mean(r)) : null, acc: mean(xs.map(({ g, a }) => a.acc[g.me!])), errors: e / xs.length, gifts: gi / xs.length, castled: c / xs.length };
}
/** Le partite analizzate più vecchie contro le più recenti. Serve almeno una settimana di distanza. */
export function compare(items: Item[]): [Snapshot, Snapshot] | null {
  const xs = items.filter((x) => x.g.end).sort((a, b) => a.g.end - b.g.end), k = Math.min(15, Math.floor(xs.length / 2));
  if (k < 5) return null;
  const old = snap(xs.slice(0, k)), now = snap(xs.slice(-k));
  return now.from - old.to >= 6 * 86400 ? [old, now] : null;
}
