// L'istruttore: decide su cosa fermarsi, cosa chiedere e come reagire. Solo logica, niente interfaccia.
import { distance, isSlider, lineKind, parseBoard, sqIdx, sqName, type Color } from './board';
import { inWords } from './names';
import { accOf, causeOf, evAt, fenAt, humanMove, isSerious, linesAt, moveNo, moverOf, type Analysis, type Game, type Tag } from './game';
import { foeName, twins, type Item } from './coach';
import { HABIT, il, lower, note, reason, story, type Shape } from './words';

export type Quiz = { tag: Tag | null; question: string; hint: { text: string; shapes: Shape[] }; piece: { text: string; shapes: Shape[] }; mate: number | null };
export type Homework = { tag: Tag; at: number };
export type Pick = (key: string, xs: string[]) => string;

/** Il fatto principale, senza frasi di riempimento e senza rimandi ai pulsanti. */
const fact = (ts: string[]) => (ts.filter((s) => !/^(Meglio|Doveva|L'hai giocata|Non perd|Qui avev|La stessa|Mossa (sana|normale)|Buona risposta)/.test(s))[0] ?? '').replace(': guarda la sequenza', '');
const main = (tags: Tag[]) => tags.find((t) => t !== 'far');

/** La domanda su un tuo errore: cosa chiedere, che indizio dare, quale pezzo muovere. */
export function quiz(a: Analysis, ply: number, me: Color, pick: Pick): Quiz {
  const i = ply - 1, p = a.plies[i], tag = main(p.tags) ?? null, fen = fenAt(a, i), A = parseBoard(fen), B = parseBoard(p.fen), ls = linesAt(a, i);
  const ev = evAt(a, i), mate = ev.mate !== undefined && ev.cp > 0 === (me === 'w') ? Math.abs(ev.mate) : null;
  const played = lower(inWords(fen, p.uci)), took = p.san.includes('x') ? `hai preso in ${sqName(sqIdx(p.uci.slice(2, 4)))} con ${il(A[sqIdx(p.uci.slice(0, 2))])}` : `hai giocato ${played}`;
  const Q: Partial<Record<Tag, string[]>> = {
    ignored: ['Prima di muovere: cosa sta attaccando lui, adesso?', 'C’è un tuo pezzo che non sta tranquillo. Quale? Poi muovi.'],
    enprise: [`In partita ${took}. La casa dove sei finito era controllata. Trova di meglio.`, `Qui hai scelto ${played}, ma lui ti aspettava. Cosa giochi stavolta?`],
    opened: ['Attento a quale pezzo sposti: uno di questi sta facendo da scudo. Cosa giochi?', `Con ${played} hai aperto una linea a lui. Trova una mossa che non lo aiuti.`],
    undefended: ['Uno dei tuoi pezzi qui ha un lavoro: ne sta difendendo un altro. Muovi senza licenziarlo.'],
    poison: [`In partita ${took}. Domanda: chi riprende? Poi fammi vedere una mossa migliore.`, `Prendere in ${sqName(sqIdx(p.uci.slice(2, 4)))} sembrava un regalo. Lo era davvero? Cosa giochi adesso?`],
    fork: ['Lui sta preparando un colpo doppio. Lo vedi arrivare? Fermalo.', 'C’è una casa da cui lui può attaccarne due insieme. Cosa giochi?'],
    pin: ['Due tuoi pezzi sono in fila. Prima che se ne accorga lui, cosa giochi?'],
    mate: ['Qui il tuo re è in pericolo serio. Quali scacchi può darti? Mettiti al sicuro.', 'Lui minaccia qualcosa di brutto. Trovalo, e fermalo.'],
    seq: ['Qui non basta guardare una mossa: se prendi, e lui riprende, poi? Pensaci, e muovi.'],
    stalemate: ['Stai vincendo, ma attento: se gli togli tutte le mosse è patta. Come continui?'],
    'miss-mate': [`Qui avevi il matto${mate ? ` in ${mate}` : ''}. Prova tutti gli scacchi, uno per uno.`, `C’è un matto${mate ? ` in ${mate}` : ''} sulla scacchiera. Trovalo.`],
    'miss-free': ['C’è un regalo sulla scacchiera. Lo vedi?', 'Lui ha lasciato qualcosa in presa. Vai a prenderlo.'],
    'miss-fork': ['Un tuo pezzo può attaccarne due insieme. Quale?'],
  };
  const k = causeOf(A, p.uci, B, p.lines, p.ev, me), hint: { text: string; shapes: Shape[] } = { text: tag ? HABIT[tag].ask : 'Guarda prima gli scacchi, poi le prese, poi le minacce. In quest’ordine.', shapes: [] };
  const best = ls[0].pv[0], to = sqIdx(best.slice(2, 4));
  if (tag === 'miss-free') hint.text = `Guarda ${il(A[to] || 'p')} in ${sqName(to)}: è difes${'rq'.includes((A[to] || 'p').toLowerCase()) ? 'a' : 'o'} da qualcuno?`, hint.shapes = [{ sq: to, kind: 'info' }];
  else if (tag === 'miss-mate') hint.text = 'Conta le case dove può scappare il suo re. Quale scacco gliene lascia una sola?', hint.shapes = [{ sq: A.indexOf(me === 'w' ? 'k' : 'K'), kind: 'info' }];
  else if ('by' in k && A[k.by] === B[k.by]) {
    const far = isSlider(A[k.by]) && distance(k.by, k.sq) >= 2 ? `: segui la sua ${lineKind(k.by, k.sq)} fino in fondo` : '';
    hint.text = `Tieni d'occhio ${il(A[k.by])} in ${sqName(k.by)}${far}.`;
    hint.shapes = [{ sq: k.by, kind: 'bad' }];
  } else if ((k.t === 'fork' || k.t === 'pin') && A[k.from] === B[k.from]) (hint.text = `Tieni d'occhio ${il(A[k.from])} in ${sqName(k.from)}: dove può andare?`), (hint.shapes = [{ sq: k.from, kind: 'bad' }]);
  const h = humanMove(fen, ls, me, p.uci)!.line.pv[0], f = sqIdx(h.slice(0, 2));
  return { tag, mate, question: tag && Q[tag] ? pick('q-' + tag, Q[tag]!) : 'Qui c’era di meglio. Cosa giochi?', hint, piece: { text: `Ti dico il pezzo: ${il(A[f])} in ${sqName(f)}. Dove ${'rq'.includes(A[f].toLowerCase()) ? 'la' : 'lo'} metti?`, shapes: [{ sq: f, kind: 'good' }] } };
}

export type Ctx = { items: Item[]; home: Homework | null; avg: number | null; hour: number; streak: number };

export function intro(a: Analysis, g: Game, me: Color, x: Ctx, pick: Pick): string[] {
  const out: string[] = [], t = story(a, g, me), acc = a.acc[me];
  const res = g.result === '1/2-1/2' ? 'draw' : !/^[01]/.test(g.result) ? null : (g.result === '1-0') === (me === 'w') ? 'win' : 'loss';
  const flipped = t.lines.some((l) => l.includes('ribaltata')), had = t.lines.some((l) => l.includes('in mano'));
  const who = g.me ? `contro ${foeName(g)}` : '';
  out.push(
    res === 'loss' ? (had ? pick('i-had', [`Partita ${who} persa, ma la stavi vincendo. Vediamo dove è scappata.`, `Questa brucia, perché ${who} eri avanti. Guardiamola insieme con calma.`])
        : pick('i-loss', [`Allora, partita ${who}. È andata male, ma è da queste che si impara. Vediamola.`, `Persa ${who}. Niente drammi: cerchiamo la mossa che la spiega.`]))
    : res === 'win' ? (flipped ? pick('i-flip', [`Vinta ${who} dopo essere stato quasi perso. Bello, ma vediamo come non finirci più.`]) : pick('i-win', [`Vinta ${who}. Bravo. Anche nelle vittorie però c'è da imparare.`, `Bella vittoria ${who}. Adesso guardiamo cosa si poteva fare ancora meglio.`]))
    : res === 'draw' ? `Patta ${who}. Vediamo se c'era di più.` : 'Guardiamo questa partita insieme.',
  );
  if (x.home && g.end * 1000 > x.home.at) {
    const n = a.plies.filter((p, i) => moverOf(a, i) === me && isSerious(p.cls) && main(p.tags) === x.home!.tag).length, h = HABIT[x.home.tag];
    out.push(n === 0 ? `L'altra volta ti avevo lasciato una domanda: "${h.ask}" Qui quell'errore non l'hai fatto nemmeno una volta. Si vede il lavoro.`
      : `Ti ricordi la domanda dell'altra volta? "${h.ask}" Qui ${n === 1 ? 'ti è scappato ancora una volta' : `è tornato ${n} volte`}. Ci torniamo sopra.`);
  } else if (x.avg !== null && Math.abs(acc - x.avg) >= 6)
    out.push(acc > x.avg ? `Hai giocato più preciso del solito: ${Math.round(acc)} per cento, di media fai ${Math.round(x.avg)}.` : `Eri meno preciso del solito: ${Math.round(acc)} per cento, di media fai ${Math.round(x.avg)}.`);
  return out.map((s) => s.replace(/ {2,}/g, ' ').replace(/ ([.,])/g, '$1'));
}

export type Try = { ok: boolean; best: boolean; same: boolean; text: string; shapes: Shape[] };
/** Reazione a una mossa provata. `t` è l'analisi della sola mossa provata. */
export function react(a: Analysis, ply: number, me: Color, uci: string, t: Analysis, tries: number, pick: Pick): Try {
  const i = ply - 1, p = a.plies[i], fen = fenAt(a, i), ls = linesAt(a, i), n = note(t, 1, me);
  const same = uci === p.uci, best = uci.slice(0, 4) === ls[0].pv[0].slice(0, 4);
  const mateNow = evAt(a, i).mate !== undefined && evAt(a, i).cp > 0 === (me === 'w'), tp = t.plies[0];
  const keepsMate = tp.ev.mate !== undefined && tp.ev.cp > 0 === (me === 'w');
  const ok = !same && (best || (mateNow && p.tags.includes('miss-mate') ? keepsMate : tp.loss <= 5 && !isSerious(tp.cls)));
  const why = fact(n.text);
  if (!ok) return { ok, best, same, shapes: n.shapes, text: `${same ? 'Questa è proprio quella che hai giocato in partita.' : pick('no', ['Mmh, non ancora.', 'Capisco l’idea, ma no.', 'Attento.', 'No, guarda cosa succede.'])} ${why || (p.tags.includes('miss-mate') ? 'Così il matto sfuma.' : 'Così la posizione peggiora.')} ${tries >= 2 ? 'Se vuoi te la mostro io.' : 'Riprova.'}` };
  const m = reason(fen, uci, me, i > 0 ? { uci: a.plies[i - 1].uci, took: a.plies[i - 1].san.includes('x') } : null, tp.ev);
  const yes = tries === 1 ? pick('yes1', ['Esatto, al primo colpo.', 'Sì! Subito.', 'Perfetto.']) : pick('yes2', ['Eccola.', 'Sì, questa.', 'Ci sei arrivato.']);
  // trovata subito ora, ma in partita giocata di fretta: è l'osservazione più utile che si possa fare
  const rushed = tries === 1 && p.spent !== undefined && p.spent < 6 ? ` In partita qui ci hai messo ${p.spent < 1.5 ? 'un secondo' : Math.round(p.spent) + ' secondi'}. Non ti manca l'occhio: ti manca la pausa.` : '';
  return { ok, best, same, shapes: [], text: `${yes} ${m}${!best && !mateNow ? ` Il motore preferiva ${lower(inWords(fen, ls[0].pv[0]))}, ma la tua va benissimo.` : ''}${rushed}`.replace(/ {2,}/g, ' ') };
}

/** Quante altre volte ti è successo: è la differenza fra un errore e un'abitudine. */
export function habitLine(a: Analysis, g: Game, ply: number, items: Item[]): string {
  const tag = main(a.plies[ply - 1].tags);
  if (!tag) return '';
  const games = new Set(twins(items, tag, { game: g.id, ply }).filter((r) => r.game !== g.id).map((r) => r.game)).size;
  return games >= 2 ? `Ti è già successo in altre ${games} partite: è una tua abitudine.` : games === 1 ? 'Ti è già successo in un’altra partita.' : '';
}

export type Bag = { tag: Tag | null; lines: { k: 'good' | 'bad' | 'home'; text: string }[] };
/** La chiusura: una cosa fatta bene, una da correggere, una domanda da portarsi via. */
export function bag(a: Analysis, g: Game, me: Color, fixed: number, wrong: number, x: Ctx): Bag {
  const own = a.plies.flatMap((p, i) => (moverOf(a, i) === me ? [{ p, i }] : [])), st = story(a, g, me), tag = st.lesson?.tag ?? null, lines: Bag['lines'] = [];
  const star = own.find(({ p }) => p.cls === 'brilliant') ?? own.find(({ p }) => p.cls === 'great'), first = a.plies[0] ? moverOf(a, 0) : 'w';
  const ph = (['opening', 'middle', 'end'] as const).map((k) => ({ k, n: own.filter(({ p }) => p.phase === k).length, acc: accOf(a.plies, first, me, undefined, k) })).filter((q) => q.n >= 4).sort((p, q) => q.acc - p.acc);
  const NAME = { opening: 'apertura', middle: 'mediogioco', end: 'finale' };
  if (star) lines.push({ k: 'good', text: `${inWords(fenAt(a, star.i), star.p.uci)}, alla mossa ${moveNo(a, star.i)}: ${star.p.cls === 'brilliant' ? 'un sacrificio che funziona' : 'era l’unica buona e l’hai trovata'}.` });
  else if (ph[0] && ph[0].acc >= 70) lines.push({ k: 'good', text: `La tua fase migliore è stata ${ph[0].k === 'opening' ? 'l’' : 'il '}${NAME[ph[0].k]}: ${Math.round(ph[0].acc)}% di precisione.` });
  if (st.lesson) lines.push({ k: 'bad', text: `L’errore che pesa di più: ${lower(inWords(fenAt(a, st.lesson.ply - 1), a.plies[st.lesson.ply - 1].uci))}, alla mossa ${moveNo(a, st.lesson.ply - 1)}. ${HABIT[st.lesson.tag].long}` });
  if (wrong) lines.push({ k: fixed === wrong ? 'good' : 'home', text: fixed ? `Hai corretto ${fixed === wrong ? 'tutti i tuoi errori' : `${fixed} errori su ${wrong}`}.` : `Hai ${wrong === 1 ? 'un errore' : wrong + ' errori'} da riprovare: tornaci quando vuoi.` });
  if (x.streak >= 2 && g.outcome === 'loss') lines.push({ k: 'home', text: `Vieni da ${x.streak} sconfitte di fila: adesso stacca un attimo.` });
  return { tag, lines };
}

const PIECE: Record<string, string> = { R: 're', D: 'donna', T: 'torre', A: 'alfiere', C: 'cavallo' };
/** Trasforma le sigle in parole, così la voce dice "cavallo prende in f 7, scacco" e non "C x f 7 più". */
export function spoken(s: string): string {
  return s
    .replace(/(pedone) [a-h][1-8] prende/gi, '$1 prende') // la casa di partenza si vede sulla scacchiera
    .replace(/O-O-O([+#]?)/g, 'arrocco lungo').replace(/O-O([+#]?)/g, 'arrocco corto')
    .replace(/(?<![\p{L}\d])([RDTAC])?([a-h])?([1-8])?(x)?([a-h])([1-8])(?:=([DTAC]))?([+#])?(?![\p{L}\d])/gu, (all, p, f, r, x, c, n, q, e) => {
      if (!p && !x && !q && !e) return f || r ? all : `${c} ${n}`;
      return `${p ? PIECE[p] : 'pedone'}${x ? ' prende' : ''} in ${c} ${n}${q ? `, promuove a ${PIECE[q]}` : ''}${e === '#' ? ', matto' : e ? ', scacco' : ''}`;
    })
    .replace(/\s*\((\d+ punt[io])\)/g, ', $1,').replace(/,+(?=[.,;:?!])/g, '').replace(/−(?=\d)/g, 'meno ').replace(/["“”]/g, '').replace(/%/g, ' per cento').replace(/…/g, ',');
}
