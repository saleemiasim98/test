// L'istruttore: decide su cosa fermarsi, cosa chiedere e come reagire. Solo logica, niente interfaccia.
import { distance, isSlider, lineKind, other, parseBoard, sqIdx, sqName, type Color } from './board';
import { causeOf, evAt, fenAt, forSide, humanMove, isSerious, linesAt, meritOf, moveNo, moverOf, sanOf, winAt, type Analysis, type Game, type Tag } from './game';
import { foeName, twins, type Item } from './coach';
import { HABIT, il, itSan, meritText, note, points, sayMove, story, type Shape } from './words';

export type Beat =
  | { kind: 'say'; ply: number; text: string; shapes: Shape[] }
  | { kind: 'ask'; ply: number; tag: Tag; question: string; hint: { text: string; shapes: Shape[] }; piece: { text: string; shapes: Shape[] }; mate: number | null };
export type Homework = { tag: Tag; at: number };
export type Pick = (key: string, xs: string[]) => string;

/** Il fatto principale, senza frasi di riempimento e senza rimandi ai pulsanti. */
const fact = (ts: string[]) => (ts.filter((s) => !/^(Meglio|Doveva|L'hai giocata|Non perd|Qui avev|La stessa|Mossa (sana|normale)|Buona risposta)/.test(s))[0] ?? '').replace(': guarda la sequenza', '');
const main = (tags: Tag[]) => tags.find((t) => t !== 'far');

/** I momenti della lezione: pochi, in ordine di gioco, scelti per quanto insegnano. */
export function plan(a: Analysis, me: Color, pick: Pick, max = 5): Beat[] {
  const c: { w: number; b: Beat }[] = [];
  const seen = new Map<Tag, number>(), done = new Set<string>();
  a.plies.forEach((p, i) => {
    const mine = moverOf(a, i) === me, before = forSide(winAt(a, i), me), ply = i + 1;
    if (mine && isSerious(p.cls) && main(p.tags) && before >= 18 && linesAt(a, i)[0]) {
      const tag = main(p.tags)!, sol = tag + linesAt(a, i)[0].pv[0], k = seen.get(tag) ?? 0;
      if (k >= 2 || done.has(sol)) return; // la stessa soluzione due volte non insegna niente
      seen.set(tag, k + 1);
      done.add(sol);
      c.push({ w: (p.loss + (tag === 'miss-mate' ? 30 : 0) + 10) / (1 + k * 0.7), b: ask(a, ply, me, tag, pick) });
    } else if (mine && (p.cls === 'brilliant' || p.cls === 'great')) {
      c.push({ w: p.cls === 'brilliant' ? 45 : 20, b: { kind: 'say', ply, shapes: note(a, ply, me).shapes, text: `${pick('bella', ['Questa mi è piaciuta.', 'Fermiamoci un attimo su una cosa fatta bene.', 'Guarda che bella questa.'])} ${note(a, ply, me).title}. ${note(a, ply, me).text[0]}` } });
    } else if (!mine && p.cls === 'blunder' && a.plies[i + 1] && !isSerious(a.plies[i + 1].cls) && a.plies[i + 1].loss < 5 && before > 25) {
      c.push({ w: p.loss * 0.45, b: { kind: 'say', ply: ply + 1, shapes: [], text: `${pick('punito', ['Qui ti ha fatto un regalo e tu l’hai preso.', 'Lui sbaglia, e stavolta sei pronto.', 'Buon occhio qui.'])} ${fact(note(a, ply, me).text)} ${sayMove(fenAt(a, ply), a.plies[i + 1].uci, me)}.` } });
    }
  });
  const asks = c.filter((x) => x.b.kind === 'ask').sort((x, y) => y.w - x.w).slice(0, max - 1);
  const says = c.filter((x) => x.b.kind === 'say').sort((x, y) => y.w - x.w).filter((x, i, xs) => xs.findIndex((y) => y.b.ply === x.b.ply) === i).slice(0, Math.max(1, max - asks.length));
  return [...asks, ...says].map((x) => x.b).sort((x, y) => x.ply - y.ply);
}

function ask(a: Analysis, ply: number, me: Color, tag: Tag, pick: Pick): Beat {
  const i = ply - 1, p = a.plies[i], fen = fenAt(a, i), A = parseBoard(fen), B = parseBoard(p.fen), ls = linesAt(a, i);
  const ev = evAt(a, i), mate = ev.mate !== undefined && ev.cp > 0 === (me === 'w') ? Math.abs(ev.mate) : null;
  const no = moveNo(a, i), played = itSan(p.san), took = p.san.includes('x') ? `hai preso in ${sqName(sqIdx(p.uci.slice(2, 4)))} con ${il(A[sqIdx(p.uci.slice(0, 2))])}` : `hai giocato ${played}`, stop = pick('stop', [`Mossa ${no}, fermo qui.`, `Ecco, qui. Mossa ${no}.`, `Mossa ${no}: guarda bene la posizione.`, `Fermiamoci alla mossa ${no}.`]);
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
  const k = causeOf(A, p.uci, B, p.lines, p.ev, me), hint: { text: string; shapes: Shape[] } = { text: HABIT[tag].ask, shapes: [] };
  const best = ls[0].pv[0], to = sqIdx(best.slice(2, 4));
  if (tag === 'miss-free') hint.text = `Guarda ${il(A[to] || 'p')} in ${sqName(to)}: è difes${'rq'.includes((A[to] || 'p').toLowerCase()) ? 'a' : 'o'} da qualcuno?`, hint.shapes = [{ sq: to, kind: 'info' }];
  else if (tag === 'miss-mate') hint.text = 'Conta le case dove può scappare il suo re. Quale scacco gliene lascia una sola?', hint.shapes = [{ sq: A.indexOf(me === 'w' ? 'k' : 'K'), kind: 'info' }];
  else if ('by' in k && A[k.by] === B[k.by]) {
    const far = isSlider(A[k.by]) && distance(k.by, k.sq) >= 2 ? `: segui la sua ${lineKind(k.by, k.sq)} fino in fondo` : '';
    hint.text = `Tieni d'occhio ${il(A[k.by])} in ${sqName(k.by)}${far}.`;
    hint.shapes = [{ sq: k.by, kind: 'bad' }];
  } else if ((k.t === 'fork' || k.t === 'pin') && A[k.from] === B[k.from]) (hint.text = `Tieni d'occhio ${il(A[k.from])} in ${sqName(k.from)}: dove può andare?`), (hint.shapes = [{ sq: k.from, kind: 'bad' }]);
  const h = humanMove(fen, ls, me, p.uci)!.line.pv[0], f = sqIdx(h.slice(0, 2));
  return { kind: 'ask', ply, tag, mate, question: `${stop} ${pick('q-' + tag, Q[tag] ?? ['Cosa giochi qui?'])}`, hint, piece: { text: `Ti dico il pezzo: ${il(A[f])} in ${sqName(f)}. Dove ${'rq'.includes(A[f].toLowerCase()) ? 'la' : 'lo'} metti?`, shapes: [{ sq: f, kind: 'good' }] } };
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
  const i = ply - 1, p = a.plies[i], fen = fenAt(a, i), A = parseBoard(fen), ls = linesAt(a, i), n = note(t, 1, me);
  const same = uci === p.uci, best = uci.slice(0, 4) === ls[0].pv[0].slice(0, 4);
  const mateNow = evAt(a, i).mate !== undefined && evAt(a, i).cp > 0 === (me === 'w'), tp = t.plies[0];
  const keepsMate = tp.ev.mate !== undefined && tp.ev.cp > 0 === (me === 'w');
  const ok = !same && (best || (mateNow && p.tags.includes('miss-mate') ? keepsMate : tp.loss <= 5 && !isSerious(tp.cls)));
  const why = fact(n.text);
  if (!ok) return { ok, best, same, shapes: n.shapes, text: `${same ? 'Questa è proprio quella che hai giocato in partita.' : pick('no', ['Mmh, non ancora.', 'Capisco l’idea, ma no.', 'Attento.', 'No, guarda cosa succede.'])} ${why || (p.tags.includes('miss-mate') ? 'Così il matto sfuma.' : 'Così la posizione peggiora.')} ${tries >= 2 ? 'Se vuoi te la mostro io.' : 'Riprova.'}` };
  const mr = meritOf(A, uci, tp.ev, me, p.tags.includes('mate'), sanOf(fen, uci)), left = tp.ev.mate ? Math.abs(tp.ev.mate) : 0;
  const m = mr.t === 'mate' ? (left ? `Da qui è matto in ${left}.` : '') : mr.t === 'free' ? (/gratis/.test(meritText(mr, A, uci, true)) ? 'Gratis.' : `Guadagni ${points(mr.gain)}.`) : meritText(mr, A, uci, true) ? `Così ${meritText(mr, A, uci, true).replace(/^mette/, 'metti').replace(/^attacca/, 'attacchi').replace(/^protegge/, 'proteggi').replace(/^ferma/, 'fermi').replace(/^inchioda/, 'inchiodi').replace(/^porta/, 'porti').replace(/^dà/, 'dai').replace(/^promuove/, 'promuovi').replace(/tiene l/, 'tieni l')}.` : '';
  const yes = tries === 1 ? pick('yes1', ['Esatto, al primo colpo.', 'Sì! Subito.', 'Perfetto.']) : pick('yes2', ['Eccola.', 'Sì, questa.', 'Ci sei arrivato.']);
  // trovata subito ora, ma in partita giocata di fretta: è l'osservazione più utile che si possa fare
  const rushed = tries === 1 && p.spent !== undefined && p.spent < 6 ? ` In partita qui ci hai messo ${p.spent < 1.5 ? 'un secondo' : Math.round(p.spent) + ' secondi'}. Non ti manca l'occhio: ti manca la pausa.` : '';
  return { ok, best, same, shapes: [], text: `${yes} ${sayMove(fen, uci, me)}. ${m}${!best && !mateNow ? ` Il motore preferiva ${itSan(sanOf(fen, ls[0].pv[0]))}, ma la tua va benissimo.` : ''}${rushed}`.replace(/ {2,}/g, ' ') };
}

/** Dopo la risposta: cosa era successo in partita e quante altre volte. */
export function after(a: Analysis, g: Game, ply: number, me: Color, items: Item[], solved: boolean, first = true): string {
  const p = a.plies[ply - 1], tag = main(p.tags)!, n = note(a, ply, me);
  const tw = twins(items, tag, { game: g.id, ply }).filter((r) => r.game !== g.id), games = new Set(tw.map((r) => r.game)).size;
  const what = tag === 'miss-mate' ? '' : fact(n.text);
  const past = first && games >= 2 ? ` Ti è già successo in altre ${games} partite: è una tua abitudine, quindi vale doppio.` : first && games === 1 ? ' Ti è già successo in un’altra partita, teniamolo d’occhio.' : '';
  return `${solved ? `In partita invece hai giocato ${itSan(p.san)}.` : ''} ${what}${past}`.replace(/ {2,}/g, ' ').trim();
}

export function outro(beats: Beat[], right: number, total: number, x: Ctx, pick: Pick): { text: string[]; tag: Tag | null } {
  const tags = beats.flatMap((b) => (b.kind === 'ask' ? [b.tag] : [])), count = new Map<Tag, number>();
  tags.forEach((t) => count.set(t, (count.get(t) ?? 0) + 1));
  const tag = [...count].sort((p, q) => q[1] - p[1])[0]?.[0] ?? null;
  if (!tag) return { tag, text: ['Partita pulita: non ho trovato errori gravi su cui fermarci. Così si sale.'] };
  const t = [total && right === total ? `Le hai trovate tutte, ${total} su ${total}.` : right ? `Ne hai trovate ${right} su ${total}. ${right * 2 >= total ? 'Buono.' : 'Le altre le rivediamo in allenamento.'}` : 'Oggi erano dure. Te le rimetto in allenamento, vedrai che la prossima volta escono.'];
  t.push(`${pick('home', ['Portati via una cosa sola.', 'Per la prossima partita, una domanda sola.', 'Il compito è uno.'])} Prima di ogni mossa chiediti: ${HABIT[tag].ask}`);
  if (x.streak >= 2) t.push(`E adesso stacca: vieni da ${x.streak} sconfitte di fila.`);
  else if (x.hour >= 23 || x.hour < 5) t.push('È tardi: la prossima falla domani, da riposato.');
  return { tag, text: t };
}

/** Mentre scorri le mosse da solo: parla solo quando serve, altrimenti niente. */
export function remark(a: Analysis, ply: number, me: Color): string | null {
  if (ply <= 0) return null;
  const p = a.plies[ply - 1], mine = moverOf(a, ply - 1) === me, n = note(a, ply, me);
  if (p.san.endsWith('#')) return mine ? 'Matto. Bravo.' : 'E qui è matto.';
  if (p.cls === 'brilliant' || p.cls === 'great') return `${n.title}. ${n.text[0]}`;
  if (isSerious(p.cls) && (mine || p.loss >= 15)) return n.text.slice(0, 2).join(' ').replace(': guarda la sequenza', '');
  if (ply === a.book + 1 && a.book >= 4 && a.opening) return `Qui finisce la teoria della ${a.opening.family}.`;
  return null;
}

const PIECE: Record<string, string> = { R: 're', D: 'donna', T: 'torre', A: 'alfiere', C: 'cavallo' };
/** Trasforma le sigle in parole, così la voce dice "cavallo prende in f 7, scacco" e non "C x f 7 più". */
export function spoken(s: string): string {
  return s
    .replace(/O-O-O([+#]?)/g, 'arrocco lungo').replace(/O-O([+#]?)/g, 'arrocco corto')
    .replace(/(?<![\p{L}\d])([RDTAC])?([a-h])?([1-8])?(x)?([a-h])([1-8])(?:=([DTAC]))?([+#])?(?![\p{L}\d])/gu, (all, p, f, r, x, c, n, q, e) => {
      if (!p && !x && !q && !e) return f || r ? all : `${c} ${n}`;
      return `${p ? PIECE[p] : 'pedone'}${x ? ' prende' : ''} in ${c} ${n}${q ? `, promuove a ${PIECE[q]}` : ''}${e === '#' ? ', matto' : e ? ', scacco' : ''}`;
    })
    .replace(/\s*\((\d+ punt[io])\)/g, ', $1,').replace(/,+(?=[.,;:?!])/g, '').replace(/−(?=\d)/g, 'meno ').replace(/["“”]/g, '').replace(/%/g, ' per cento').replace(/…/g, ',');
}
export { other };
