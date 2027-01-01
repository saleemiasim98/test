// Le domande all'istruttore. Quelle di scacchi si risolvono qui, sulla posizione vera; le altre passano a Claude.
import { Chess } from 'chess.js';
import { attackers, colorOf, hanging, inCheck, kingSq, other, parseBoard, sqIdx, sqName, turnOf, type Color } from './board';
import type { Analyst } from './engine';
import { analyze, fenAt, forSide, meritOf, moveNo, moverOf, sanOf, winPct, type Analysis, type Game } from './game';
import { KNOW, type Card } from '../data/know';
import { light, pc, type Habit, type Mood, type Profile, type Snapshot } from './coach';
import { planFor } from './openings';
import { evText, HABIT, il, itSan, meritText, note, sayMove, type Shape } from './words';

export type ChatCtx = {
  fen: string; me: Color; eng: Analyst; a: Analysis | null; ply: number; g: Game | null;
  /** Se sta cercando la risposta a una domanda, l'indizio da dare al posto della soluzione. */
  quiz: string | null;
  /** Si chiacchiera in generale, senza una posizione davanti. */
  free?: boolean;
  /** L'ultima partita analizzata, raccontata in due righe. */
  last?: Record<'any' | 'loss' | 'win', { text: string; id: string } | null>;
  /** Com'era e com'è: le prime partite analizzate contro le ultime. */
  change?: [Snapshot, Snapshot] | null;
  habits: Habit[]; mood: Mood | null; profile: Profile | null; goal: number;
};
export type Answer = { text: string; shapes?: Shape[]; line?: string[]; go?: string };

export const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, ' ').replace(/\s+/g, ' ').trim();
const PIECES: Record<string, string> = { cavallo: 'n', cavalli: 'n', alfiere: 'b', torre: 'r', donna: 'q', regina: 'q', re: 'k', pedone: 'p', pedina: 'p' };
const SIGLE: Record<string, string> = { r: 'k', d: 'q', t: 'r', a: 'b', c: 'n' };

/** "cavallo in f3", "Cf3", "donna prende h8", "e4", "arrocco lungo" */
export function readMove(fen: string, text: string): string | null {
  const c = new Chess(fen), legal = c.moves({ verbose: true }), t = plain(text);
  if (/arrocc|o-o|0-0/.test(t)) {
    const long = /lungo|o-o-o|0-0-0/.test(t), m = legal.find((x) => x.san.startsWith(long ? 'O-O-O' : 'O-O') && (long || !x.san.startsWith('O-O-O')));
    return m ? m.from + m.to : null;
  }
  const sq = [...t.replace(/\b([a-h]) ([1-8])\b/g, '$1$2').matchAll(/([a-h][1-8])/g)].map((m) => m[1]);
  if (!sq.length) {
    // "prendo la torre con la donna"
    const m = t.match(/(?:prend|mangi|cattur)\w* (?:il |la |lo |l |quel |quella )?(?:suo |sua )?(\w+)(?:.*\bcon (?:il |la |l )?(?:mio |mia )?(\w+))?/), what = m && PIECES[m[1]], by = m?.[2] && PIECES[m[2]];
    const xs = what ? legal.filter((x) => x.captured === what && (!by || x.piece === by)) : [];
    return xs.length === 1 || (xs.length && by) ? xs[0].from + xs[0].to + (xs[0].promotion ? 'q' : '') : null;
  }
  const to = sq[sq.length - 1], word = Object.keys(PIECES).find((p) => new RegExp(`\\b${p}\\b`).test(t));
  const sig = t.match(/(?:^|\s)([rdtac])([a-h]?[1-8]?)x?[a-h][1-8][+#]?(?=\s|$|[?.!,])/), pawn = /(?:^|\s)(?:[a-h]x)?[a-h][1-8](?:=?[dq])?[+#]?(?=\s|$|[?.!,])/.test(t);
  const type = word ? PIECES[word] : sig ? SIGLE[sig[1]] : pawn ? 'p' : null;
  const xs = legal.filter((m) => m.to === to && (!type || m.piece === type) && (sq.length < 2 || m.from === sq[0]) && (!m.promotion || m.promotion === 'q'));
  const m = xs[0] ?? (sq.length === 2 ? legal.find((x) => x.from === sq[0] && x.to === to) : undefined);
  return m ? m.from + m.to + (m.promotion ?? '') : null;
}

export const WORDS: [RegExp, string][] = [
  [/forchett|doppio attacco|attacco doppio/, 'Una forchetta è un solo pezzo che ne attacca due insieme. L’avversario può salvarne uno, l’altro è tuo. Il cavallo è il re delle forchette, ma le fanno anche donna e pedoni.'],
  [/inchiod/, 'Un pezzo è inchiodato quando non può spostarsi senza scoprire qualcosa di più prezioso dietro di sé. Se dietro c’è il re, non può proprio muoversi. Il trucco è attaccarlo ancora: non scappa.'],
  [/infilat/, 'L’infilata è il contrario dell’inchiodatura: davanti c’è il pezzo più prezioso. Si sposta, e tu prendi quello dietro.'],
  [/scopert/, 'Un attacco di scoperta nasce quando sposti un pezzo e dietro si libera la linea di un altro. Muovi uno, attaccano in due.'],
  [/stallo/, 'Stallo vuol dire che chi deve muovere non è sotto scacco ma non ha mosse legali: è patta. Quando stai vincendo, lascia sempre una mossa al suo re finché non dai matto.'],
  [/en passant|al varco/, 'La presa al varco: se un pedone avversario fa due passi e si ferma accanto al tuo, puoi prenderlo come se ne avesse fatto uno solo. Vale solo alla mossa subito dopo.'],
  [/svilupp/, 'Sviluppare vuol dire portare in gioco cavalli e alfieri, uno per mossa, verso il centro. Poi si arrocca. Chi è sviluppato meglio attacca per primo.'],
  [/qualita/, 'Vincere la qualità vuol dire dare un alfiere o un cavallo e prendere una torre: guadagni due punti.'],
  [/corridoio|traversa|ottava/, 'Il matto del corridoio arriva quando il re è chiuso dietro i suoi pedoni e una torre o la donna entra sull’ultima traversa. Si evita spingendo un pedone, per esempio in h3.'],
  [/opposizion/, 'Opposizione: i due re uno di fronte all’altro con una casa in mezzo. Chi non deve muovere ha il vantaggio, perché l’altro deve farsi da parte.'],
  [/zugzwang/, 'Zugzwang: sei obbligato a muovere, e qualsiasi mossa ti peggiora. Capita soprattutto nei finali.'],
  [/gambett/, 'Un gambetto è un pedone regalato in apertura per guadagnare tempo o spazio. Puoi accettarlo, ma non aggrapparti al pedone.'],
  [/pedone passato|passato/, 'Un pedone è passato quando nessun pedone avversario può più fermarlo. Va spinto se è tuo, bloccato subito se è suo.'],
  [/\btempo\b.*(scacchi|vuol|cos|signif)|guadagnare (un )?tempo|perdere (un )?tempo/, 'Un tempo è una mossa. Lo guadagni quando sviluppi un pezzo attaccando qualcosa, perché l’avversario deve rispondere a te.'],
  [/arrocc/, 'Puoi arroccare se re e torre non si sono mai mossi, se tra loro non c’è niente, se non sei sotto scacco e se il re non passa né arriva su una casa attaccata. Fallo entro la mossa dieci.'],
  [/valor|quanto val|punti (dei|di) pezz/, 'Il pedone vale uno, cavallo e alfiere tre, la torre cinque, la donna nove. Prima di uno scambio fai il conto: cosa do, cosa prendo.'],
];

/** Quello che si sa di lui, dai suoi dati: vale ovunque, anche senza una posizione. */
function personal(t: string, x: ChatCtx): Answer | null {
  const tale = x.last && (/\bpers[ao]?\b|sconfit/.test(t) ? x.last.loss : /\bvint[ao]?\b|vittori/.test(t) ? x.last.win : x.last.any);
  if (/(sono|sto) (miglior|peggior|cresc)|(miglior|peggior)at[oa]|progress|faccio passi avanti/.test(t) && (x.change || x.mood?.rating.length)) {
    const c = x.change, r = x.mood?.rating ?? [], now = r[r.length - 1]?.r, low = Math.min(...r.map((k) => k.r)), n1 = (v: number) => v.toFixed(1).replace('.', ',');
    if (!c) return { text: `È presto per dirlo con sicurezza: ho analizzato poche partite vecchie. Intanto sei a ${now}, e il tuo punto più basso è stato ${low}${now > low ? `, quindi da lì sei risalito di ${now - low}` : ''}.`, go: 'istruttore' };
    const [a, b] = c, d = b.errors - a.errors;
    return { text: `${d < -0.3 ? 'Sì, e si vede.' : d > 0.3 ? 'Nelle ultime partite no, e capita.' : 'Per ora sei stabile.'} Prima facevi ${n1(a.errors)} errori gravi a partita, adesso ${n1(b.errors)}. La precisione è passata da ${Math.round(a.acc)} a ${Math.round(b.acc)} per cento${a.rating && b.rating ? `, e il punteggio medio da ${a.rating} a ${b.rating}` : ''}.`, go: 'istruttore' };
  }
  if (tale && /(ultim\w+|appena).*(partit|giocat|pers|vint)|(partit\w+).*(ultim|appena|ora|oggi|prima)|(perche|come mai|come) (ho|l ho) (pers|vint)|com ?e andat/.test(t) && (x.free || /ultim/.test(t))) return { text: tale.text, go: 'partita/' + tale.id };
  if (x.habits[0] && /(mi[oe]i?|quali).*(errore|errori|punt\w* debol|problem|difett|lacun)|(cosa|dove|che) (sto )?sbagli|su cosa (devo )?lavor|debole.*sono|sono debole/.test(t)) {
    const h = x.habits[0], k = x.habits[1];
    return { text: `Quello che ti costa di più è questo: ${HABIT[h.tag].name.toLowerCase()}, ${h.n === 1 ? 'una volta' : h.n + ' volte'} nelle partite analizzate. Prima di ogni mossa chiediti: ${HABIT[h.tag].ask}${k ? ` Subito dopo viene: ${HABIT[k.tag].name.toLowerCase()}.` : ''}`, go: 'allenamento/errori' };
  }
  if (x.mood && /(conviene|posso|meglio) .*(giocar|un ?altra|continuar)|gioco ancora|sono stanco|\btilt|faccio un ?altra|ne faccio/.test(t) && !/con (il )?(bianco|nero)|apertur/.test(t)) {
    const l = light(x.mood);
    return { text: `${l.title}. ${l.why}` };
  }
  if (x.mood && /(come|quanto).*(sto andando|vado|sono messo)|statistic|(quant\w+) (vinc|partite (ho|gioc))|percentual/.test(t)) {
    const m = x.mood, r = m.rating[m.rating.length - 1]?.r;
    return { text: `${r ? `Sei a ${r} punti, l'obiettivo è ${x.goal}. ` : ''}Su ${m.all.n} partite fai ${pc(m.all.score)} dei punti: ${pc(m.white.score)} col Bianco e ${pc(m.black.score)} col Nero.${x.habits[0] ? ` Il primo errore da togliere è questo: ${HABIT[x.habits[0].tag].name.toLowerCase()}.` : ''}`, go: 'istruttore' };
  }
  if (x.profile && /che (tipo|genere) di giocator|(mio|che) stile/.test(t)) return { text: `${x.profile.type.name}. ${x.profile.type.text}`, go: 'istruttore' };
  if (x.mood?.rating.length && /(quant\w+|a che|qual\w*).*(punt|elo|rating|obiettiv|tappa|manca)|quanto manca/.test(t)) {
    const r = x.mood.rating[x.mood.rating.length - 1].r;
    return { text: `Sei a ${r}, l'obiettivo è ${x.goal}. La prossima tappa è ${Math.floor(r / 100) * 100 + 100}. ${x.habits[0] ? `Ci arrivi soprattutto togliendo un errore: ${HABIT[x.habits[0].tag].name.toLowerCase()}.` : ''}` };
  }
  return null;
}
/** Le schede che c'entrano con la domanda, dalla più adatta. */
export function cards(q: string, max = 3): Card[] {
  const t = plain(q);
  return KNOW.map((c, i) => ({ c, i, n: (c.q.exec(t)?.[0].length ?? 0) + (c.top && c.q.test(t) ? 100 : 0) })).filter((x) => x.n).sort((a, b) => b.n - a.n || a.i - b.i).slice(0, max).map((x) => x.c);
}
/** Le risposte che non hanno bisogno di una posizione: definizioni, consigli, e quello che si sa di lui. */
export function general(q: string, x: ChatCtx): Answer | null {
  const t = plain(q), def = WORDS.find(([r]) => r.test(t)), mine = personal(t, x);
  if (mine) return mine;
  if (def && (t.length < 45 || /cos ?e|cosa (e|sono|vuol|signif)|che (vuol|signif)|spiega|definizione|come (si fa|funziona)/.test(t)) && !cards(q).some((c) => ['arrocco', 'gdonna', 'finali', 'pedoni'].includes(c.id))) return { text: def[1] };
  const c = cards(q)[0];
  return c ? { text: typeof c.text === 'string' ? c.text : c.text[Math.floor(Math.random() * c.text.length)] } : null;
}
/** Domande vicine da proporre quando non si è capito. */
export function near(q: string): string[] {
  const t = plain(q).split(/\W+/).filter((w) => w.length > 3);
  const s = KNOW.filter((c) => c.ask).map((c) => ({ a: c.ask, n: t.filter((w) => plain(c.ask + ' ' + c.text).includes(w.slice(0, 6))).length }));
  return [...s.filter((x) => x.n).sort((a, b) => b.n - a.n), ...s.filter((x) => ['Come arrivo a mille?', 'Come mi alleno?', 'Cosa faccio col Nero in apertura?'].includes(x.a))].map((x) => x.a).filter((x, i, l) => l.indexOf(x) === i).slice(0, 3);
}

export async function answer(q: string, x: ChatCtx): Promise<Answer | null> {
  const t = plain(q), b = parseBoard(x.fen), turn = turnOf(x.fen), chess = new Chess(x.fen), myTurn = turn === x.me;
  const askWhat = /cos ?e|cosa (e|sono|vuol|signif)|che (vuol|signif)|spiegami (l|il|la|cos)|definizione/.test(t);
  const def = WORDS.find(([r]) => r.test(t));
  if (askWhat && def) return { text: def[1] };
  if (/^(ciao|ehi|hey|buongiorno|buonasera|salve)\b/.test(t) && t.length < 22) return { text: 'Ciao! Sono qui. Chiedimi quello che vuoi sulla posizione, oppure andiamo avanti.' };
  if (/^(grazie|perfetto|ok grazie|top|grande)\b/.test(t) && t.length < 30) return { text: 'Di niente. Andiamo avanti quando vuoi.' };

  if (/(chi|come).*(vinc|messo|sto andando|sta andando)|valutazion|sto (vincendo|perdendo)|quanto sto/.test(t)) {
    if (chess.isGameOver()) return { text: chess.isCheckmate() ? 'Qui è matto, la partita è finita.' : 'Qui è patta.' };
    const r = await x.eng.go(x.fen, { nodes: 200000, multipv: 1 }), ev = r.lines[0].ev, w = forSide(winPct(ev), x.me);
    const how = ev.mate !== undefined ? `${w > 50 ? 'Hai' : 'Lui ha'} un matto in ${Math.abs(ev.mate)}.` : w > 85 ? 'Stai vincendo, e di molto.' : w > 62 ? 'Stai meglio tu.' : w >= 38 ? 'È una partita equilibrata.' : w > 15 ? 'Sta meglio lui, ma si può lottare.' : 'Sei molto indietro. Cerca complicazioni: a questo livello capita di tutto.';
    return { text: `${how}${ev.mate === undefined ? ` Il motore dice ${evText({ cp: x.me === 'w' ? ev.cp : -ev.cp })} dal tuo punto di vista: ogni punto vale circa un pedone.` : ''}` };
  }
  if (/minacc|pericol|cosa (attacca|vuole)|che (vuole|intenzion)|devo aver paura|attaccat/.test(t)) {
    const risk = hanging(b, x.me, 1), shapes: Shape[] = risk.map((h) => ({ from: h.by, to: h.sq, kind: 'bad' as const }));
    if (inCheck(b, x.me)) return { text: 'Sei sotto scacco: prima di tutto para quello. Guarda se puoi mangiare il pezzo che te lo dà.' };
    const f = myTurn ? flip(x.fen) : x.fen;
    if (f) {
      const r = await x.eng.go(f, { nodes: 150000, multipv: 1 }), l = r.lines[0];
      if (l?.ev.mate !== undefined && l.ev.cp > 0 !== (x.me === 'w') && Math.abs(l.ev.mate) <= 3) return { text: `Attento: minaccia il matto in ${Math.abs(l.ev.mate)}. ${sayMove(f, l.pv[0], x.me)}.`, shapes: [arrow(l.pv[0], 'bad')] };
      if (l && !risk.length) {
        const m = meritOf(b, l.pv[0], l.ev, other(x.me), false, sanOf(f, l.pv[0]));
        if (m.t === 'fork' || m.t === 'pin') return { text: `Non prende niente subito, ma prepara questa. ${sayMove(f, l.pv[0], x.me)}, e ${meritText(m, b, l.pv[0], false)}.`, shapes: [arrow(l.pv[0], 'bad')] };
      }
    }
    if (!risk.length) return { text: `Niente di immediato: nessun tuo pezzo è in presa. Puoi pensare al tuo piano.` };
    return { text: `${risk.length === 1 ? 'C’è una cosa da salvare' : `Ci sono ${risk.length} cose in pericolo`}: ${risk.slice(0, 3).map((h) => `${il(h.piece)} in ${sqName(h.sq)}, attaccat${'rq'.includes(h.piece.toLowerCase()) ? 'a' : 'o'} d${art(b[h.by])} in ${sqName(h.by)}`).join('; ')}.`, shapes };
  }
  if (/(posso|cosa|c e|ce) .*(prend|gratis|mangi)|regal/.test(t) && !readMove(x.fen, q)) {
    const prey = hanging(b, other(x.me), 1);
    if (x.quiz) return { text: x.quiz };
    return prey.length ? { text: `Sì: ${prey.slice(0, 3).map((h) => `${il(h.piece)} in ${sqName(h.sq)}, con ${il(b[h.by])}`).join('; ')}.`, shapes: prey.map((h) => ({ from: h.by, to: h.sq, kind: 'good' as const })) } : { text: 'No, in questo momento tutti i suoi pezzi sono difesi o fuori portata.' };
  }
  // «ma il cavallo non difendeva?»: si conta chi attacca e chi difende la casa dove arriva la sua risposta migliore
  if (!x.quiz && !myTurn && /difend|protegg|copr[ie]|difes/.test(t) && !/come (mi |si |posso )?difend/.test(t) && !chess.isGameOver()) {
    const r = x.a && x.ply > 0 ? x.a.plies[x.ply - 1].lines[0]?.pv[0] : (await x.eng.go(x.fen, { nodes: 120000, multipv: 1 })).lines[0]?.pv[0], to = r ? sqIdx(r.slice(2, 4)) : -1;
    if (r && b[to] && colorOf(b[to]!) === x.me) {
      const foes = attackers(b, to, other(x.me)), mates = attackers(b, to, x.me), list = (k: number[], my: string) => k.map((s) => `${my} ${il(b[s]).replace(/^(il|lo|la|l')\s*/, '')} in ${sqName(s)}`).join(' e ');
      const word = Object.keys(PIECES).find((p) => new RegExp(`\\b${p}\\b`).test(t)), own = word ? b.map((p, i) => (p && colorOf(p) === x.me && p.toLowerCase() === PIECES[word] ? i : -1)).filter((i) => i >= 0) : [];
      const last = x.a && x.ply > 0 ? sqIdx(x.a.plies[x.ply - 1].uci.slice(2, 4)) : -1, one = own.includes(last) ? last : own.length === 1 ? own[0] : -1, holds = mates.includes(one);
      const san = sanOf(x.fen, r), name = sqName(to);
      return { text: `${one >= 0 ? (holds ? `Sì, ${il(b[one])} in ${sqName(one)} difende ${name}, ma non basta.` : `No: ${il(b[one])} in ${sqName(one)} non arriva in ${name}, e il problema è lì.`) : `Il problema è in ${name}.`} ${foes.length === 1 ? 'La attacca' : 'La attaccano'} ${list(foes, 'suo').replace(/suo (donna|torre)/g, 'la sua $1').replace(/suo /g, 'il suo ')}${mates.length ? `, e tu la difendi ${mates.length === 1 ? 'solo ' : ''}con ${mates.map((s) => `${il(b[s])} in ${sqName(s)}`).join(' e ')}` : ', e non la difende nessuno'}. ${sayMove(x.fen, r, x.me)}${san.endsWith('#') ? '' : '.'}`.replace(/!\.$/, '!'), shapes: [...foes.map((s) => ({ from: s, to, kind: 'bad' as const })), ...mates.map((s) => ({ from: s, to, kind: 'good' as const }))] };
    }
  }
  const asks = !/posso arrocc|perche.*arrocc/.test(t) && /(se|e se|provo|giocassi|giocav|gioco|invece|muovo|metto|sposto|prendo|mangio|perche non|va bene|era meglio)/.test(t);
  let at = x.fen, mv = asks ? readMove(at, q) : null;
  // «e se giocavo…»: parla della mossa che ha appena fatto, quindi si torna a prima
  if (asks && x.a && x.ply > 0 && moverOf(x.a, x.ply - 1) === x.me && (!mv || /\b\w+avo\b|\b\w+evo\b|avessi|avrei|era meglio|invece/.test(t))) {
    const f = fenAt(x.a, x.ply - 1), m = readMove(f, q);
    if (m) ((mv = m), (at = f));
  }
  if (mv) {
    if (x.quiz) return { text: 'Non te lo dico a parole: giocala sulla scacchiera e vediamo cosa succede.' };
    const san = sanOf(at, mv), r = await analyze({ id: 'chat', pgn: `[FEN "${at}"]\n1. ${san}` }, x.eng, { quality: 'fast' }), n = note(r, 1, x.me), bad = r.plies[0].loss > 5;
    return { text: `${sayMove(at, mv, x.me)}. ${bad ? 'No, non va.' : r.plies[0].cls === 'best' ? 'Ottima.' : 'Si può fare.'} ${n.text.join(' ').replace(': guarda la sequenza', '')}`, shapes: n.shapes.length ? n.shapes : [arrow(mv, bad ? 'bad' : 'good')], line: bad ? [mv, ...(r.plies[0].lines[0]?.pv.slice(0, 3) ?? [])] : undefined };
  }
  if (/(cosa|che) (devo |dovrei |potrei |si |mi conviene )?(fare|faccio|gioco|giocare|gioca|muovo|muovere|consigli)|mossa (migliore|giusta)|giocherest|farest|miglior(e)? mossa|suggeri|aiuto|aiutami/.test(t)) {
    if (x.quiz) return { text: `Ti do un indizio, non la soluzione. ${x.quiz}` };
    if (chess.isGameOver()) return { text: 'La partita qui è finita.' };
    const r = await x.eng.go(x.fen, { nodes: 250000, multipv: 1 }), l = r.lines[0], m = meritText(meritOf(b, l.pv[0], l.ev, turn, false, sanOf(x.fen, l.pv[0])), b, l.pv[0], myTurn);
    return { text: `${myTurn ? 'Io giocherei questa.' : 'Tocca a lui, e la sua mossa migliore è questa.'} ${sayMove(x.fen, l.pv[0], x.me)}${m ? `: ${m}` : ''}.`, shapes: [arrow(l.pv[0], myTurn ? 'good' : 'bad')], line: l.pv.slice(0, 4) };
  }
  if (/^(ma |e )?(perche|come mai|in che senso|spiega(mi|melo)?|non (ho |l ho )?capi\w*)( (non |no )?(e |era |va |andava )?(cosi )?(sbagliat[ao]|male|bene|un errore|un errore grave|una svista|buona|giusta|grave)?)? ?[?!.]*$/.test(t) && x.a && x.ply > 0 && !x.quiz) {
    const n = note(x.a, x.ply, x.me);
    return { text: `${n.title}. ${n.text.join(' ').replace(': guarda la sequenza', '')}`, shapes: n.shapes, line: undefined };
  }
  if (/apertura|teoria|piano/.test(t) && x.a?.opening) {
    const p = planFor(x.a.opening.family, x.me);
    return { text: `Qui siete in una ${x.a.opening.family}, fino alla mossa ${Math.ceil(x.a.book / 2)}. ${p ?? 'Porta fuori cavalli e alfieri, arrocca, e tieni un pedone al centro.'}` };
  }
  if (/arrocc/.test(t) && /posso|si puo|perche|riesco/.test(t)) return { text: castle(x.fen, x.me) };
  return null;
}
const arrow = (u: string, kind: 'good' | 'bad'): Shape => ({ from: sqIdx(u.slice(0, 2)), to: sqIdx(u.slice(2, 4)), kind });
const art = (p: string) => (il(p).startsWith("l'") ? "all'alfiere" : il(p).startsWith('la ') ? 'alla ' + il(p).slice(3) : 'al ' + il(p).slice(3));
/** Una domanda di scacchi non riconosciuta, mentre si guarda una mossa: meglio ripetere quello che è certo su quella mossa che inventare. */
export function about(q: string, x: ChatCtx): Answer | null {
  if (x.free || x.quiz || !x.a || !x.ply || !/\b(cavall|alfier|torr|donna|regina|re\b|pedon|pedin|mossa|mosse|scacco|matto|pezz|casa|[a-h][1-8]\b|perche|sbagli|error|svista|meglio)/.test(plain(q))) return null;
  const n = note(x.a, x.ply, x.me);
  return { text: `${n.title}. ${n.text.join(' ').replace(': guarda la sequenza', '')}`, shapes: n.shapes };
}
/** Si può arroccare adesso? E se no, per quale delle regole. */
function castle(fen: string, me: Color): string {
  const p = fen.split(' '), b = parseBoard(fen), row = me === 'w' ? 56 : 0, r = p[2], has = (k: string) => r.includes(me === 'w' ? k : k.toLowerCase());
  const one = (k: string): string | null => {
    const short = k === 'K', name = short ? 'corto' : 'lungo';
    if (!has(k)) return `quello ${name} è perso, perché il re o quella torre si sono già mossi`;
    if ((short ? [5, 6] : [1, 2, 3]).some((c) => b[row + c])) return `per quello ${name} ci sono ancora pezzi in mezzo`;
    if (inCheck(b, me)) return `per quello ${name} devi prima uscire dallo scacco`;
    const bad = (short ? [5, 6] : [3, 2]).find((c) => attackers(b, row + c, other(me)).length);
    return bad === undefined ? null : `per quello ${name} il re passerebbe da ${sqName(row + bad)}, che è controllata da ${il(b[attackers(b, row + bad, other(me))[0]])} in ${sqName(attackers(b, row + bad, other(me))[0])}`;
  };
  if (b[kingSq(b, me)] && kingSq(b, me) >> 3 === row >> 3 && [6, 2].includes(kingSq(b, me) & 7) && !has('K') && !has('Q')) return 'Il tuo re è già sul lato: l’arrocco l’hai fatto, o comunque non si può più.';
  const k = one('K'), q = one('Q');
  if (!k || !q) return `Sì, puoi arroccare ${!k && !q ? 'da tutte e due le parti' : !k ? 'corto' : 'lungo'}${p[1] === me ? '' : ', appena tocca a te'}.`;
  return `No, adesso no: ${k}; ${q}.`;
}
/** La stessa posizione, ma col tratto all'altro: serve a vedere cosa minaccia. */
function flip(fen: string): string | null {
  const p = fen.split(' ');
  p[1] = p[1] === 'w' ? 'b' : 'w';
  p[3] = '-';
  try {
    const c = new Chess(p.join(' '));
    return c.isGameOver() ? null : p.join(' ');
  } catch { return null; }
}

// ---------------------------------------------------------------- Claude

export const PERSONA = `Sei l'istruttore di scacchi dentro il programma "Secondo". Parli in italiano, a voce, a un principiante sveglio che vuole salire di livello.
Come parli: caldo e diretto, come un amico bravo a scacchi. Due o tre frasi, massimo quattro. Niente elenchi, niente markdown, niente emoji. Fa fatica a immaginare le mosse scritte in sigle: di' "il cavallo in f3", mai "Cf3", e mentre spieghi usa lo strumento mostra per disegnare frecce sulla scacchiera.
Cosa puoi affermare: solo quello che sta nei fatti qui sotto o che ti restituiscono gli strumenti. Prima di dire che una mossa è buona, cattiva, vince o perde qualcosa, controllala con valuta_mossa. Se non lo sai, dillo.
Se ha torto, diglielo con gentilezza e fagli vedere perché. Non adularlo. Se la domanda non c'entra con gli scacchi rispondi in breve e torna alla partita.`;

export async function facts(x: ChatCtx): Promise<string> {
  const b = parseBoard(x.fen), side = (c: Color) => (c === 'w' ? 'Bianco' : 'Nero'), out: string[] = [];
  out.push(`Posizione (FEN): ${x.fen}. Lui ha il ${side(x.me)}. Tocca al ${side(turnOf(x.fen))}.`);
  const where = (c: Color) => b.map((p, i) => (p && colorOf(p) === c ? `${il(p)} ${sqName(i)}` : '')).filter(Boolean).join(', ');
  out.push(`Pezzi suoi: ${where(x.me)}. Pezzi dell'avversario: ${where(other(x.me))}.`);
  const h1 = hanging(b, x.me, 1), h2 = hanging(b, other(x.me), 1), say = (h: typeof h1) => h.map((k) => `${il(k.piece)} ${sqName(k.sq)} (da ${il(b[k.by])} ${sqName(k.by)})`).join(', ') || 'nessuno';
  out.push(`Suoi pezzi in presa: ${say(h1)}. Pezzi avversari in presa: ${say(h2)}.`);
  if (!new Chess(x.fen).isGameOver()) {
    const r = await x.eng.go(x.fen, { nodes: 150000, multipv: 3 });
    out.push(`Stockfish, mosse migliori: ${r.lines.map((l) => `${sanOf(x.fen, l.pv[0])} (${sayMove(x.fen, l.pv[0], x.me)}; ${evText(l.ev)} per il Bianco)`).join('; ')}.`);
  }
  if (x.a && x.g) {
    out.push(`Partita: ${x.g.white} (Bianco) contro ${x.g.black} (Nero), risultato ${x.g.result}. Apertura: ${x.a.opening?.family ?? 'non riconosciuta'}. Precisione sua ${Math.round(x.a.acc[x.me])}%.`);
    if (x.ply > 0) {
      const n = note(x.a, x.ply, x.me);
      out.push(`Ultima mossa mostrata: ${moveNo(x.a, x.ply - 1)}${moverOf(x.a, x.ply - 1) === 'w' ? '.' : '...'} ${itSan(x.a.plies[x.ply - 1].san)}, giocata ${moverOf(x.a, x.ply - 1) === x.me ? 'da lui' : "dall'avversario"}. Commento: ${n.text.join(' ')}`);
    }
  }
  if (x.habits.length) out.push(`I suoi errori ricorrenti: ${x.habits.slice(0, 3).map((h) => `${HABIT[h.tag].name} (${h.n})`).join(', ')}.`);
  if (x.mood) out.push(`Rendimento: ${pc(x.mood.all.score)} dei punti su ${x.mood.all.n} partite. Obiettivo ${x.goal}.`);
  if (x.quiz) out.push(`ATTENZIONE: in questo momento sta cercando da solo la mossa giusta. Non rivelarla e non disegnarla, nemmeno in parte, a meno che chieda chiaramente la soluzione. Indizio che puoi usare: ${x.quiz}`);
  return out.join('\n');
}

/** Per il modello che gira nel browser: è piccolo, quindi poche regole chiare e solo appunti già controllati. */
export const SMALL = `Sei un istruttore di scacchi italiano e stai chiacchierando a voce con un tuo allievo principiante. Gli dai del tu.
Rispondi proprio a quello che ha detto, in due o tre frasi semplici e naturali, come un amico simpatico. Se ti racconta qualcosa di sé, interessati a quella cosa e fagli una domanda breve, senza riportarlo subito agli scacchi. Non salutare ogni volta, non fare elenchi.
Di scacchi puoi dire solo quello che c'è negli APPUNTI. Se negli appunti non c'è la risposta, dillo con semplicità e non inventare mosse, nomi o numeri.
Non parlare del suo punteggio o dei suoi errori se non te lo chiede.`;
export async function notes(q: string, x: ChatCtx): Promise<string> {
  const out = cards(q).map((c) => (typeof c.text === 'string' ? c.text : c.text[0]));
  const def = WORDS.find(([r]) => r.test(plain(q)));
  if (def) out.push(def[1]);
  if (!x.free) out.push(await facts(x));
  else if (/\b(mi[oe]i?|io|ho|sono|devo|posso|partit\w*)\b/.test(plain(q))) {
    if (x.mood) out.push(`Di lui: ${x.mood.rating.length ? `punteggio ${x.mood.rating[x.mood.rating.length - 1].r}, ` : ''}obiettivo ${x.goal}, ${x.mood.all.n} partite giocate.${x.habits[0] ? ` L'errore che fa di più: ${HABIT[x.habits[0].tag].name.toLowerCase()}.` : ''}`);
    if (x.last?.any) out.push(`La sua ultima partita: ${x.last.any.text}`);
  }
  return out.length ? out.map((t) => '- ' + t).join('\n') : '- Nessun appunto su questo argomento.';
}
/** Toglie quello che il modello si è inventato: le frasi con case che non stanno negli appunti, e i giri a vuoto. */
export function honest(text: string, known: string): string {
  const t = text.replace(/<think>[\s\S]*?(<\/think>|$)/g, '').replace(/[*_#`]+/g, '').replace(/^\s*[-•]\s*/gm, '').replace(/\p{Extended_Pictographic}/gu, '').replace(/\s+/g, ' ').trim();
  const ok = new Set((known.toLowerCase().match(/\b[a-h][1-8]\b/g) ?? [])), seen = new Set<string>(), out: string[] = [];
  for (const s of t.match(/[^.!?]+[.!?]*/g) ?? []) {
    const k = plain(s).slice(0, 60);
    if (seen.has(k)) break;
    seen.add(k);
    if ((s.toLowerCase().match(/\b[a-h][1-8]\b/g) ?? []).every((c) => ok.has(c))) out.push(s.trim());
    if (out.length === 5) break;
  }
  // una frase lasciata a metà dal limite di lunghezza non si legge
  if (out.length > 1 && !/[.!?]$/.test(out[out.length - 1])) out.pop();
  return out.join(' ');
}

/** Prompt completo da portare in una chat di Claude quando il programma gira fuori da Claude. */
export const handoff = async (q: string, x: ChatCtx) => `Sto rivedendo una mia partita di scacchi e ho una domanda. Rispondi in italiano, semplice e breve, da istruttore. Sono un principiante e faccio fatica a visualizzare le sigle: descrivi le mosse a parole o fammi vedere la scacchiera.\n\nDomanda: ${q}\n\nFatti verificati:\n${await facts({ ...x, quiz: null })}`;
