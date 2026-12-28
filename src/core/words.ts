// Le parole: ogni spiegazione nasce da fatti calcolati sulla scacchiera.
import { Chess } from 'chess.js';
import { applyUci, between, colorOf, distance, isSlider, lineKind, openedLines, other, parseBoard, sqIdx, sqName, val, type Board, type Color } from './board';
import { causeOf, fenAt, forSide, humanMove, isBad, isSerious, linesAt, meritOf, moveNo, moverOf, sanOf, winAt, type Analysis, type Cause, type Cls, type Game, type Merit, type Tag } from './game';
import type { Line } from './engine';

type G = { n: string; art: string; f: boolean };
const N: Record<string, G> = {
  p: { n: 'pedone', art: 'il ', f: false }, n: { n: 'cavallo', art: 'il ', f: false }, b: { n: 'alfiere', art: "l'", f: false },
  r: { n: 'torre', art: 'la ', f: true }, q: { n: 'donna', art: 'la ', f: true }, k: { n: 're', art: 'il ', f: false },
};
const g = (p: string) => N[p.toLowerCase()];
export const il = (p: string) => g(p).art + g(p).n;
export const un = (p: string) => (g(p).f ? 'una ' : 'un ') + g(p).n;
const il2 = (p: string, mine: boolean) => (g(p).f ? 'la ' : 'il ') + (mine ? (g(p).f ? 'tua ' : 'tuo ') : g(p).f ? 'sua ' : 'suo ') + g(p).n;
const al2 = (p: string, mine: boolean) => 'a' + (g(p).f ? 'lla ' : 'l ') + il2(p, mine).slice(3);
const dal2 = (p: string, mine: boolean) => 'da' + (g(p).f ? 'lla ' : 'l ') + il2(p, mine).slice(3);
const lo = (p: string) => (g(p).f ? 'la' : 'lo');
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const o = (p: string, m: string, f: string) => (g(p).f ? f : m);
const join = (xs: string[]) => (xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' e ' + xs[xs.length - 1]);
export const points = (n: number) => (n === 1 ? '1 punto' : n + ' punti');

const LETTER: Record<string, string> = { K: 'R', Q: 'D', R: 'T', B: 'A', N: 'C' };
/** Notazione italiana: Nf3 diventa Cf3. */
export const itSan = (san: string) => san.replace(/[KQRBN]/g, (c) => LETTER[c]);

export const CLS: Record<Cls, { name: string; mark: string; plural: string }> = {
  brilliant: { name: 'Geniale', mark: '!!', plural: 'Geniali' }, great: { name: 'Grande mossa', mark: '!', plural: 'Grandi mosse' },
  best: { name: 'La migliore', mark: '★', plural: 'Migliori' }, good: { name: 'Buona', mark: '✓', plural: 'Buone' },
  book: { name: 'Teoria', mark: '≡', plural: 'Di teoria' }, forced: { name: 'Obbligata', mark: '•', plural: 'Obbligate' },
  inaccuracy: { name: 'Imprecisa', mark: '?!', plural: 'Imprecise' }, mistake: { name: 'Errore', mark: '?', plural: 'Errori' },
  miss: { name: 'Occasione persa', mark: '✕', plural: 'Occasioni perse' }, blunder: { name: 'Svista grave', mark: '??', plural: 'Sviste gravi' },
};

/** I nomi degli errori ricorrenti, con la domanda che li evita. */
export const HABIT: Record<Tag, { name: string; ask: string; long: string }> = {
  enprise: { name: 'Pezzo messo in presa', ask: 'La casa dove vado è controllata?', long: 'Sposti un pezzo dove l’avversario può prenderlo.' },
  ignored: { name: 'Minaccia non vista', ask: 'Cosa attacca la sua ultima mossa?', long: 'Un tuo pezzo era già attaccato e hai giocato altro.' },
  opened: { name: 'Linea aperta da solo', ask: 'Cosa c’è dietro il pezzo che sposto?', long: 'Sposti un pezzo che faceva da scudo e scopri quello dietro.' },
  undefended: { name: 'Difensore spostato', ask: 'Questo pezzo stava difendendo qualcosa?', long: 'Muovi l’unico pezzo che ne proteggeva un altro.' },
  poison: { name: 'Presa avvelenata', ask: 'Chi riprende?', long: 'Prendi un pezzo difeso e perdi più di quanto guadagni.' },
  fork: { name: 'Doppio attacco subito', ask: 'C’è una casa da cui ne attacca due?', long: 'Lasci una casa da cui un solo pezzo ne attacca due.' },
  pin: { name: 'Inchiodatura subita', ask: 'I miei pezzi sono in fila?', long: 'Due tuoi pezzi restano sulla stessa linea.' },
  mate: { name: 'Matto concesso', ask: 'Quali scacchi può darmi adesso?', long: 'La tua mossa permette un matto in poche mosse.' },
  seq: { name: 'Combinazione non vista', ask: 'Se prendo e riprende, poi cosa succede?', long: 'Perdi materiale dopo una serie di mosse obbligate.' },
  stalemate: { name: 'Stallo', ask: 'Dopo questa mossa gli resta una mossa legale?', long: 'Hai lasciato il re avversario senza mosse: patta.' },
  'miss-mate': { name: 'Matto mancato', ask: 'Quali scacchi posso dare?', long: 'Avevi il matto e hai giocato altro.' },
  'miss-free': { name: 'Regalo non preso', ask: 'C’è qualcosa da prendere gratis?', long: 'Un pezzo avversario era in presa e non l’hai preso.' },
  'miss-fork': { name: 'Doppio attacco mancato', ask: 'Un mio pezzo può attaccarne due?', long: 'Potevi attaccare due pezzi insieme.' },
  far: { name: 'Colpo da lontano', ask: 'Da dove arrivano i suoi alfieri, torri e donna?', long: 'Il pezzo che ti punisce arriva da almeno tre case di distanza.' },
};

export type Shape = { from: number; to: number; kind: 'bad' | 'good' | 'info' } | { sq: number; kind: 'bad' | 'good' | 'info' };
export type Demo = { label: string; start: string; ucis: string[]; tone: 'bad' | 'good' };
export type Note = { title: string; cls: Cls | null; text: string[]; shapes: Shape[]; demos: Demo[]; ask?: string };

/** "Il suo alfiere prende la tua donna in d1, scacco" */
export function sayMove(fen: string, uci: string, me: Color): string {
  const b = parseBoard(fen), from = sqIdx(uci.slice(0, 2)), to = sqIdx(uci.slice(2, 4)), p = b[from];
  if (!p) return '';
  const mine = colorOf(p) === me;
  let san = '';
  try {
    san = new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] ?? 'q' }).san;
  } catch {
    return '';
  }
  let s: string;
  if (san.startsWith('O-O')) s = (mine ? 'Arrocchi ' : 'Arrocca ') + (san.startsWith('O-O-O') ? 'lungo' : 'corto');
  else if (san.includes('x')) s = `${cap(il2(p, mine))} prende ${il2(b[to] || (mine ? 'p' : 'P'), !mine)} in ${sqName(to)}`;
  else s = `${cap(il2(p, mine))} va in ${sqName(to)}`;
  if (uci[4]) s += ' e diventa ' + un(uci[4]);
  return s + (san.endsWith('#') ? ': matto!' : san.endsWith('+') ? ', scacco' : '');
}

function along(a: number, z: number) {
  const k = lineKind(a, z);
  return !k ? '' : k === 'traversa' ? 'sulla traversa' : k === 'colonna' ? 'sulla colonna' : 'sulla diagonale';
}

function causeText(k: Cause, A: Board, B: Board, uci: string, mine: boolean): { text: string; shapes: Shape[] } | null {
  const from = sqIdx(uci.slice(0, 2)), moved = A[from];
  const far = (by: number, sq: number) => (isSlider(B[by]) ? (distance(by, sq) >= 3 ? `, da lontano ${along(by, sq)}` : ` ${along(by, sq)}`) : '');
  switch (k.t) {
    case 'mate':
      return { text: mine ? `Così permetti ${k.n === 1 ? 'il matto alla prossima mossa' : `un matto in ${k.n}`}.` : `Così ti permette ${k.n === 1 ? 'il matto subito' : `un matto in ${k.n}`}.`, shapes: [] };
    case 'enprise':
      return {
        text: k.sq === sqIdx(uci.slice(2, 4))
          ? `${mine ? 'Hai messo' : 'Ha messo'} ${il(B[k.sq])} in ${sqName(k.sq)}, dove ${il2(B[k.by], !mine)} può prender${lo(B[k.sq])}${far(k.by, k.sq)}.`
          : `${cap(il2(B[k.sq], mine))} in ${sqName(k.sq)} resta in presa: ${il2(B[k.by], !mine)} può prender${lo(B[k.sq])}${far(k.by, k.sq)}.`,
        shapes: [{ from: k.by, to: k.sq, kind: 'bad' }],
      };
    case 'poison':
      return {
        text: `${cap(il(k.took!))} in ${sqName(k.sq)} era difes${o(k.took!, 'o', 'a')} ${dal2(B[k.by], !mine)}${far(k.by, k.sq)}: ${mine ? 'dai' : 'dà'} ${un(B[k.sq])} (${points(val(B[k.sq]))}) per ${un(k.took!)} (${points(val(k.took!))}).`,
        shapes: [{ from: k.by, to: k.sq, kind: 'bad' }],
      };
    case 'ignored':
      return {
        text: `${cap(il2(B[k.sq], mine))} in ${sqName(k.sq)} era già attaccat${o(B[k.sq], 'o', 'a')} ${dal2(B[k.by], !mine)}${far(k.by, k.sq)}, e ${mine ? 'hai giocato' : 'ha giocato'} altro.`,
        shapes: [{ from: k.by, to: k.sq, kind: 'bad' }],
      };
    case 'opened':
      return {
        text: `${cap(il(moved))} in ${sqName(k.through)} faceva da scudo. Spostandol${o(moved, 'o', 'a')} si è aperta la ${lineKind(k.by, k.sq)}, e ora ${il2(B[k.by], !mine)} in ${sqName(k.by)} vede ${il2(B[k.sq], mine)} in ${sqName(k.sq)}.`,
        shapes: [{ from: k.by, to: k.sq, kind: 'bad' }, { sq: k.through, kind: 'info' }],
      };
    case 'undefended':
      return {
        text: `${cap(il(moved))} difendeva ${il2(B[k.sq], mine)} in ${sqName(k.sq)}. Spostandol${o(moved, 'o', 'a')}, ${il2(B[k.by], !mine)} può prender${lo(B[k.sq])}.`,
        shapes: [{ from: k.by, to: k.sq, kind: 'bad' }],
      };
    case 'fork':
      return {
        text: `Ora ${il2(B[k.from], !mine)} può andare in ${sqName(k.to)} e attaccare insieme ${join(k.targets.map((t) => il2(B[t] || 'p', mine)))}.`,
        shapes: [{ from: k.from, to: k.to, kind: 'bad' }, ...k.targets.map((t) => ({ sq: t, kind: 'bad' as const }))],
      };
    case 'pin':
      return {
        text: `Ora ${il2(B[k.from], !mine)} può andare in ${sqName(k.to)} e inchiodare ${il2(B[k.pinned] || 'p', mine)}: dietro c'è ${il2(B[k.behind] || 'k', mine)}.`,
        shapes: [{ from: k.from, to: k.to, kind: 'bad' }, { sq: k.pinned, kind: 'bad' }, { sq: k.behind, kind: 'bad' }],
      };
    case 'seq':
      return { text: `Con le mosse che seguono ${mine ? 'perdi' : 'perde'} ${points(k.points)} di materiale: guarda la sequenza.`, shapes: [] };
    default:
      return null;
  }
}

export function meritText(m: Merit, A: Board, uci: string, mine: boolean): string {
  const B = applyUci(A, uci), from = sqIdx(uci.slice(0, 2));
  switch (m.t) {
    case 'mate': return m.n === 1 ? 'è matto subito' : `porta al matto in ${m.n}`;
    case 'free': return m.gain >= val(m.piece) ? `prende ${il2(m.piece, !mine)} gratis` : `prende ${il2(m.piece, !mine)} e guadagna ${points(m.gain)}`;
    case 'fork': return `attacca insieme ${join(m.targets.map((t) => il2(B[t], !mine)))}`;
    case 'saves': return `mette al sicuro ${il2(A[from], mine)}, che era attaccat${o(A[from], 'o', 'a')}`;
    case 'covers': return `protegge ${il2(A[m.sq], mine)} in ${sqName(m.sq)}`;
    case 'stops-mate': return 'ferma il matto';
    case 'pin': return `inchioda ${il2(B[m.pinned], !mine)}: dietro ha ${il2(B[m.behind], !mine)}`;
    case 'castle': return 'mette il re al sicuro';
    case 'promo': return 'promuove il pedone';
    case 'check': return 'dà scacco e tiene l’iniziativa';
    case 'develops': return 'porta in gioco un pezzo nuovo';
    default: return '';
  }
}

const arrow = (uci: string, kind: 'good' | 'bad' | 'info'): Shape => ({ from: sqIdx(uci.slice(0, 2)), to: sqIdx(uci.slice(2, 4)), kind });

export function note(a: Analysis, ply: number, me: Color): Note {
  if (ply <= 0) return { title: 'Inizio partita', cls: null, text: ['Vai avanti con le frecce, oppure premi Film per farti raccontare la partita.'], shapes: [], demos: [] };
  const i = ply - 1, p = a.plies[i], mover = moverOf(a, i), mine = mover === me;
  const fenA = fenAt(a, i), A = parseBoard(fenA), B = parseBoard(p.fen), lines = linesAt(a, i), best = lines[0];
  const said = sayMove(fenA, p.uci, me);
  const text: string[] = [], shapes: Shape[] = [], demos: Demo[] = [];
  let ask: string | undefined;
  const wasMate = best && best.ev.mate !== undefined && best.ev.cp > 0 === (mover === 'w');

  if (!p.lines.length && !p.san.endsWith('#') && !p.tags.includes('stalemate') && stale(p.fen)) text.push('Stallo: il re non è sotto scacco ma non ha più mosse legali. È patta.');
  else if (p.san.endsWith('#')) text.push(mine ? 'Matto. Partita chiusa.' : 'Matto. Qui finisce la partita.');
  else if (isBad(p.cls)) {
    if (p.tags.includes('stalemate')) {
      text.push(B && a.plies[i].lines.length ? `Al re ${mine ? 'avversario' : ''} non resta quasi nessuna mossa: appena finiscono è stallo, cioè patta, anche se ${mine ? 'stavi' : 'stava'} vincendo.`.replace('  ', ' ') : 'Stallo: il re non è sotto scacco ma non ha più mosse, quindi è patta.');
      ask = HABIT.stalemate.ask;
    } else {
      const k = causeOf(A, p.uci, B, p.lines, p.ev, mover);
      // se l'occasione persa pesa più del danno, si parte da quella
      const top = best ? meritOf(A, best.pv[0], best.ev, mover) : null;
      const missedBig = top?.t === 'free' && top.gain >= 3 && p.tags[0] === 'miss-free' ? top : null;
      const small = 'sq' in k && val(B[k.sq]) < 3;
      if (p.tags[0] === 'miss-mate') text.push(mine ? 'Qui avevi il matto.' : 'Qui aveva il matto.');
      else if (missedBig) text.push(`${cap(il2(missedBig.piece, !mine))} in ${sqName(missedBig.sq)} era in presa e non l'${mine ? 'hai' : 'ha'} pres${o(missedBig.piece, 'o', 'a')}.`), shapes.push(arrow(best.pv[0], 'good'));
      const ct = (missedBig && small) || (p.tags[0] === 'miss-mate' && k.t !== 'mate') ? null : causeText(k, A, B, p.uci, mine);
      if (ct) text.push(ct.text), shapes.push(...ct.shapes);
      if (k.t !== 'none') ask = HABIT[k.t].ask;
      if (p.tags[0]?.startsWith('miss')) ask = HABIT[p.tags[0]].ask;
      if (p.lines[0] && (ct || isSerious(p.cls))) demos.push({ label: k.t === 'mate' ? 'Mostra il matto' : mine ? 'Mostra cosa succede' : 'Mostra come punirlo', start: p.fen, ucis: p.lines[0].pv.slice(0, k.t === 'mate' ? 9 : k.t === 'seq' ? 6 : 4), tone: 'bad' });
    }
    if (best) {
      const hm = humanMove(fenA, lines, mover, p.uci)!, l = hm.line, san = sanOf(fenA, l.pv[0]);
      const mr = meritOf(A, l.pv[0], l.ev, mover, p.tags.includes('mate'), san), pm = meritOf(A, p.uci, { cp: 0 }, mover, false, p.san);
      // un merito che aveva anche la mossa giocata non spiega niente
      const mt = (mr.t === 'saves' && pm.t === 'saves') || (mr.t === 'develops' && pm.t === 'develops') || (mr.t === 'castle' && pm.t === 'castle') ? '' : meritText(mr, A, l.pv[0], mine);
      if (!text.length && !mt) text.push(mine ? 'Non perdi subito materiale, ma la posizione peggiora.' : 'Non perde subito materiale, ma la sua posizione peggiora.');
      text.push(`${mine ? 'Meglio' : 'Doveva giocare'} ${itSan(san)}${mt ? ': ' + mt : ''}.${hm.simple ? ` Il motore preferiva ${itSan(sanOf(fenA, best.pv[0]))}, ma questa vale quasi uguale ed è più facile da trovare.` : ''}`);
      demos.push({ label: wasMate ? 'Mostra il matto mancato' : 'Mostra la mossa giusta', start: fenA, ucis: l.pv.slice(0, wasMate ? 9 : 4), tone: 'good' });
      const miss = p.tags.find((t) => t.startsWith('miss'));
      if (miss && !p.tags.some((t) => ['enprise', 'ignored', 'opened', 'poison', 'mate', 'undefended'].includes(t))) ask = HABIT[miss].ask;
    }
    if (mine && p.spent !== undefined && p.spent < 4 && isSerious(p.cls)) text.push(`L'hai giocata in ${p.spent < 1 ? 'meno di un secondo' : Math.round(p.spent) + ' secondi'}.`);
  } else {
    const m = meritOf(A, p.uci, p.ev, mover, false, p.san);
    const mt = meritText(m, A, p.uci, mine);
    if (p.cls === 'brilliant') text.push(mine ? 'Lasci un pezzo in presa, eppure è la mossa migliore: se lo prende, sta peggio.' : 'Lascia un pezzo in presa, ma attento: è la mossa migliore.');
    else if (p.cls === 'great') text.push(`Era l'unica mossa buona${mt ? ': ' + mt : ''}. Le altre erano molto peggio.`);
    else if (p.cls === 'book') text.push(ply === a.book && a.opening ? `${a.opening.family}: fin qui è tutta teoria.` : 'Mossa di teoria.');
    else if (p.cls === 'forced') text.push('Unica mossa legale.');
    else if (mt) text.push(cap(mt) + '.');
    if (p.cls === 'good' && best && p.loss > 2) text.push(`Ancora meglio ${itSan(sanOf(fenA, best.pv[0]))}, ma la differenza è piccola.`);
  }
  // cosa ha aperto la mossa
  const op = openedLines(A, B, sqIdx(p.uci.slice(0, 2))).filter((l) => val(B[l.target]) >= 3 && (val(B[l.target]) > val(B[l.slider]) || !colorDefends(B, l.target)));
  if (op.length && !p.tags.includes('opened')) {
    const l = op[0], sMine = colorOf(B[l.slider]) === me;
    text.push(`Attenzione alla linea appena aperta: ${il2(B[l.slider], sMine)} in ${sqName(l.slider)} ora vede ${il2(B[l.target], !sMine)} in ${sqName(l.target)}.`);
    shapes.push({ from: l.slider, to: l.target, kind: 'info' });
  }
  if (!text.length) text.push(p.cls === 'best' ? (mine ? 'La stessa scelta del motore.' : 'Buona risposta.') : mine ? 'Mossa sana.' : 'Mossa normale.');
  return { title: said, cls: p.cls, text, shapes, demos, ask: mine && isBad(p.cls) ? ask : undefined };
}
const stale = (fen: string) => new Chess(fen).isStalemate();
function colorDefends(b: Board, sq: number) {
  const c = colorOf(b[sq]);
  for (let i = 0; i < 64; i++) if (i !== sq && b[i] && colorOf(b[i]) === c) {
    const x = b.slice();
    x[sq] = c === 'w' ? 'p' : 'P';
    if (attacks(x, i, sq)) return true;
  }
  return false;
}
import { attacksFrom } from './board';
const attacks = (b: Board, i: number, sq: number) => attacksFrom(b, i).includes(sq);

export const evText = (a: { cp: number; mate?: number }) =>
  a.mate !== undefined ? (a.mate === 0 ? 'matto' : `M${Math.abs(a.mate)}`) : (a.cp > 0 ? '+' : a.cp < 0 ? '−' : '') + (Math.abs(a.cp) / 100).toFixed(1).replace('.', ',');

/** I momenti che meritano una sosta: al massimo `max`, in ordine di gioco. */
export function keyMoments(a: Analysis, me: Color, max = 6): number[] {
  const xs = a.plies.map((p, i) => {
    const mine = moverOf(a, i) === me;
    let w = p.cls === 'brilliant' ? 40 : p.cls === 'great' ? 22 : isSerious(p.cls) ? p.loss + (mine ? 12 : 0) : 0;
    if (p.tags.includes('miss-mate') && mine) w += 25;
    if (p.san.endsWith('#')) w = 100;
    return { ply: i + 1, w };
  });
  return xs.filter((x) => x.w > 12).sort((x, y) => y.w - x.w).slice(0, max).map((x) => x.ply).sort((x, y) => x - y);
}

export type Story = { lines: string[]; turning: number | null; lesson: { tag: Tag; ply: number } | null };
export function story(a: Analysis, game: Game, me: Color): Story {
  const n = a.plies.length, w = (k: number) => forSide(winAt(a, k), me), lines: string[] = [];
  const outcome = game.result === '1/2-1/2' ? 'draw' : !/^[01]/.test(game.result) ? null : (game.result === '1-0') === (me === 'w') ? 'win' : 'loss';
  if (a.opening) {
    const start = w(Math.min(n, 20));
    lines.push(`${a.opening.family}, teoria fino alla mossa ${Math.ceil(a.book / 2)}. ${n < 20 ? '' : start > 62 ? 'Dopo 10 mosse eri già davanti.' : start < 38 ? 'Dopo 10 mosse eri già dietro.' : 'Dopo 10 mosse la partita era pari.'}`.trim());
  }
  // l'ultima mossa che ha deciso l'esito: da lì in poi il vantaggio non è più cambiato lato
  let turning: number | null = null;
  if (outcome === 'win' || outcome === 'loss') {
    const good = (k: number) => (outcome === 'win' ? w(k) >= 60 : w(k) <= 40);
    let k = n;
    while (k > 0 && good(k)) k--;
    if (k < n) {
      let bestDrop = 0;
      for (let j = k + 1; j <= Math.min(n, k + 6); j++) if (a.plies[j - 1].loss > bestDrop) (bestDrop = a.plies[j - 1].loss), (turning = j);
      if (turning !== null && bestDrop >= 8) {
        const p = a.plies[turning - 1], mine = moverOf(a, turning - 1) === me;
        lines.push(`La partita si è decisa alla mossa ${moveNo(a, turning - 1)}: ${mine ? 'la tua' : 'la sua'} ${itSan(p.san)}.`);
      } else turning = null;
    }
  }
  let peak = 0, low = 100;
  for (let k = 0; k <= n; k++) (peak = Math.max(peak, w(k))), (low = Math.min(low, w(k)));
  if (outcome === 'loss' && peak >= 80) lines.push('L’avevi in mano: a un certo punto stavi vincendo.');
  else if (outcome === 'win' && low <= 20) lines.push('L’hai ribaltata: a un certo punto eri quasi perso.');
  else if (outcome === 'draw' && peak >= 90) lines.push('Era vinta, ed è finita patta.');
  const base = +(game.tc?.match(/^\d+/)?.[0] ?? 0), clocks = a.plies.filter((p, i) => moverOf(a, i) === me && p.clock !== undefined), left = clocks[clocks.length - 1]?.clock;
  if (outcome === 'loss' && base >= 180 && left !== undefined && left > base * 0.6 && clocks.length > 8)
    lines.push(`Hai perso con ${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')} ancora sull'orologio: il tempo per pensare c'era.`);
  const mineBad = a.plies.map((p, i) => ({ p, i })).filter(({ p, i }) => moverOf(a, i) === me && isSerious(p.cls) && p.tags.length);
  const worst = mineBad.sort((x, y) => y.p.loss - x.p.loss || x.i - y.i)[0];
  if (!mineBad.length) lines.push('Nessun errore grave da parte tua.');
  return { lines, turning, lesson: worst ? { tag: worst.p.tags.find((t) => t !== 'far')!, ply: worst.i + 1 } : null };
}
export { al2, between, other, type Line };

/** PGN con i commenti dentro, da aprire in qualsiasi programma di scacchi. */
export function annotated(a: Analysis, g: Game, me: Color): string {
  const NAG: Partial<Record<Cls, string>> = { brilliant: '!!', great: '!', inaccuracy: '?!', mistake: '?', miss: '?', blunder: '??' };
  const head = { White: g.white, Black: g.black, Result: /^[01]/.test(g.result) ? g.result : '*', ...(g.url && { Link: g.url }), Annotator: 'Secondo' };
  const out = a.plies.map((p, i) => {
    const w = moverOf(a, i) === 'w', nt = isBad(p.cls) || p.cls === 'brilliant' || p.cls === 'great' ? ` {${note(a, i + 1, me).text.join(' ').replace(/[{}]/g, '')}}` : '';
    return `${w || i === 0 ? `${moveNo(a, i)}${w ? '.' : '...'} ` : ''}${p.san}${NAG[p.cls] ?? ''}${nt}`;
  });
  return Object.entries(head).map(([k, v]) => `[${k} "${v}"]`).join('\n') + '\n\n' + out.join(' ') + ' ' + head.Result;
}
