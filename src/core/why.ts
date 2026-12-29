// A cosa serve una mossa. Ogni frase nasce da un controllo sulla scacchiera: se il controllo non passa, la frase non esce.
import { Chess } from 'chess.js';
import {
  applyUci, attackers, attacksFrom, between, bestCaptureOf, colorOf, distance, exchange, hanging, heavyMaterial, inCheck, isSlider, kingSq, material, other, parseBoard,
  pinsBy, realTargets, sqIdx, sqName, val, type Board, type Color,
} from './board';
import { al2, cap, dal2, di2, il, il2, join, o, points, su2, un } from './names';
import type { Shape } from './words';

export type Idea = { w: number; k: string; text: string; shapes: Shape[] };
export type Before = { uci: string; took: boolean } | null;
const CENTER = [27, 28, 35, 36]; // d5 e5 d4 e4
const file = (s: number) => s & 7, row = (s: number) => s >> 3;
const pawnsOn = (b: Board, f: number, c?: Color) => b.some((p, i) => p && p.toLowerCase() === 'p' && file(i) === f && (!c || colorOf(p) === c));
const reach = (b: Board, s: number) => attacksFrom(b, s).filter((t) => !b[t] || colorOf(b[t]) !== colorOf(b[s])).length;

/** Se toccasse ancora a chi ha appena mosso, avrebbe un matto subito? È la definizione di minaccia di matto. */
export function mateThreat(fen: string): string | null {
  const x = fen.split(' ');
  x[1] = x[1] === 'w' ? 'b' : 'w';
  x[3] = '-';
  try {
    const c = new Chess(x.join(' '));
    if (new Chess(fen).inCheck()) return null;
    for (const m of c.moves({ verbose: true })) if (m.san.endsWith('#')) return m.from + m.to + (m.promotion ?? '');
  } catch { /* posizione non valida a parti invertite */ }
  return null;
}
export function passed(b: Board, s: number): boolean {
  const c = colorOf(b[s]), up = c === 'w' ? -1 : 1;
  for (let r = row(s) + up; r > 0 && r < 7; r += up) for (const f of [file(s) - 1, file(s), file(s) + 1]) if (f >= 0 && f < 8 && b[r * 8 + f]?.toLowerCase() === 'p' && colorOf(b[r * 8 + f]) !== c) return false;
  return true;
}

/** Le idee dietro una mossa, dalla più importante. `me` decide se si parla al tu o di lui. */
export function ideas(fen: string, uci: string, me: Color, prev: Before = null): Idea[] {
  const A = parseBoard(fen), B = applyUci(A, uci), from = sqIdx(uci.slice(0, 2)), to = sqIdx(uci.slice(2, 4)), p = A[from];
  if (!p) return [];
  const c = colorOf(p), foe = other(c), mine = c === me, t = p.toLowerCase(), v = (a: string, b: string) => (mine ? a : b), out: Idea[] = [];
  const add = (w: number, k: string, text: string, shapes: Shape[] = []) => out.push({ w, k, text: cap(text), shapes });
  const no = +(fen.split(' ')[5] ?? 1), hm = heavyMaterial(A), early = no <= 12 && hm > 40, end = hm <= 26;
  const ep = t === 'p' && file(from) !== file(to) && !A[to], q = A[to] || (ep ? (c === 'w' ? 'p' : 'P') : '');
  const checked = inCheck(A, c), gives = inCheck(B, foe), castle = t === 'k' && Math.abs(file(from) - file(to)) === 2;
  const wasH = hanging(A, c), nowH = hanging(B, c), mat = material(A, c);

  if (uci[4]) add(96, 'promo', `${v('promuovi', 'promuove')} il pedone: adesso ${v('hai', 'ha')} ${un(uci[4])} in più.`);
  if (castle) {
    add(80, 'castle', `${v('metti', 'mette')} il re al riparo dietro i pedoni e ${v('porti', 'porta')} in gioco la torre.`);
    return out;
  }
  if (checked) {
    const by = attackers(A, kingSq(A, c), foe)[0];
    if (to === by) add(72, 'evade', `${v('elimini', 'elimina')} ${il(A[by])} che dava scacco.`);
    else if (t === 'k') add(q ? 45 : 60, 'evade', `${v('togli', 'toglie')} il re dallo scacco.`);
    else add(72, 'evade', `${v('pari', 'para')} lo scacco mettendo ${il(p)} in mezzo.`);
  }
  if (q) {
    const g = ep ? 1 : exchange(A, from, to), back = prev?.took && prev.uci.slice(2, 4) === uci.slice(2, 4);
    if (back && g >= 0) add(88, 'retake', `${v('riprendi', 'riprende')} in ${sqName(to)}: ${mat + val(q) === 0 ? 'il materiale torna pari' : `${v('recuperi', 'recupera')} ${un(q)}`}.`);
    else if (g >= val(q) && val(q) >= 3) add(90, 'free', `${v('prendi', 'prende')} ${il2(q, !mine)} gratis: ${bestCaptureOf(B, to) || attackers(B, to, foe).length ? `se riprende, ${v('ci guadagni', 'ci guadagna')} comunque` : 'nessuno può riprendere'}.`);
    else if (g >= val(q)) add(58, 'free', attackers(B, to, foe).length ? `${v('prendi', 'prende')} un pedone: se ${v('lui riprende, ci perde', 'riprendi, ci perdi')}.` : `${v('prendi', 'prende')} un pedone gratis.`);
    else if (g > 0) add(86, 'win', `${v('dai', 'dà')} ${un(p)} e ${v('prendi', 'prende')} ${un(q)}: ${v('guadagni', 'guadagna')} ${points(g)}.`);
    else if (g === 0 && val(q) >= 3) add(62, 'trade', `${v('cambi', 'cambia')} ${un(p)} con ${un(q)}, alla pari.${mat >= 3 ? ` ${v('Sei', 'È')} in vantaggio: ogni cambio ${v('ti', 'gli')} semplifica la vita.` : ''}`);
    else if (g < 0) add(56, 'gives', `${v('dai', 'dà')} ${un(p)} per ${un(q)}.`);
    else if (g === 0) add(50, 'trade', `${v('cambi', 'cambia')} un pedone${CENTER.includes(to) ? ' e ' + v('sciogli', 'scioglie') + ' la tensione al centro' : ''}.`);
  }
  const tm = !gives && !end ? mateThreat(apply1(fen, uci)) : null;
  if (tm) add(92, 'mate-threat', `${v('minacci', 'minaccia')} il matto in ${tm.slice(2, 4)}.`, [{ from: sqIdx(tm.slice(0, 2)), to: sqIdx(tm.slice(2, 4)), kind: mine ? 'good' : 'bad' }]);

  const safe = !bestCaptureOf(B, to), tg = safe ? realTargets(B, to) : [], kind = mine ? ('good' as const) : ('bad' as const);
  if (tg.length >= 2) add(91, 'fork', `${v('attacchi', 'attacca')} due pezzi insieme: ${join(tg.map((x) => il2(B[x], !mine)))}.`, tg.map((x) => ({ from: to, to: x, kind })));
  const pin = safe ? pinsBy(B, to).find((x) => val(B[x.pinned]) >= 3 && !pinsBy(A, from).some((y) => y.pinned === x.pinned)) : undefined;
  if (pin) add(70, 'pin', `${v('inchiodi', 'inchioda')} ${il2(B[pin.pinned], !mine)}: se si sposta, dietro c'è ${il2(B[pin.behind], !mine)}.`, [{ from: to, to: pin.pinned, kind }, { sq: pin.behind, kind }]);

  const saved = wasH.find((h) => h.sq === from), still = nowH.some((h) => h.sq === to);
  if (saved && !still && !q && (!gives || !attackers(B, to, foe).length)) add(saved.gain >= 2 ? 84 : 65, 'saves', `${v('metti', 'mette')} al sicuro ${il(p)}, che era attaccat${o(p, 'o', 'a')} ${dal2(A[saved.by], !mine)}.`, [{ from: saved.by, to: from, kind: 'info' }]);
  const cov = wasH.find((h) => h.sq !== from && h.sq !== to && !nowH.some((n) => n.sq === h.sq) && B[h.sq] === A[h.sq]);
  if (cov) {
    const mid = between(cov.by, cov.sq).includes(to), gone = to === cov.by;
    // con uno scacco il pezzo non si può prendere solo per un attimo: non è una difesa
    if (gone || mid || attackers(B, cov.sq, c).length > attackers(A, cov.sq, c).length) add(cov.gain >= 2 ? 83 : 66, 'covers', gone ? `${v('elimini', 'elimina')} ${il(A[cov.by])} che attaccava ${il2(A[cov.sq], mine)}.` : mid ? `${v('chiudi', 'chiude')} la linea ${dal2(A[cov.by], !mine)} verso ${il2(A[cov.sq], mine)}.` : `${v('difendi', 'difende')} ${il2(A[cov.sq], mine)} in ${sqName(cov.sq)}, che era attaccat${o(A[cov.sq], 'o', 'a')}.`, [{ from: gone || mid ? cov.by : to, to: cov.sq, kind: 'info' }]);
  }
  // cosa attacca adesso che prima non attaccava
  if (tg.length < 2) {
    const old = hanging(A, foe).map((h) => h.sq), nw = hanging(B, foe).filter((h) => !old.includes(h.sq) && val(h.piece) >= 3 && h.gain >= 2 && (h.by !== to || safe))[0];
    if (nw && !(pin && pin.pinned === nw.sq)) {
const disc = nw.by !== to, where = `${sqName(nw.sq)}${mine ? '' : gives ? '' : ': te ne devi occupare'}`;
      add(gives ? 60 : 76, 'attack', disc ? `${v('scopri', 'scopre')} l'attacco ${di2(B[nw.by], mine)} ${su2(B[nw.sq], !mine)} in ${where}.` : `${v('attacchi', 'attacca')} ${il2(B[nw.sq], !mine)} in ${where}.`, [{ from: nw.by, to: nw.sq, kind }]);
    }
  }
  if (gives) add(q ? 30 : 52, 'check', `${v('dai', 'dà')} scacco, quindi ${mine ? 'lui deve' : 'devi'} rispondere subito.`);

  if (t === 'p') {
    const up = c === 'w' ? -1 : 1, hits = [file(to) - 1, file(to) + 1].filter((f) => f >= 0 && f < 8).map((f) => (row(to) + up) * 8 + f).filter((s) => s >= 0 && s < 64);
    const freed = B.flatMap((x, i) => (x && colorOf(x) === c && isSlider(x) && A[i] === x && i !== to && reach(B, i) >= reach(A, i) + 2 ? [x.toLowerCase()] : []));
    const free = freed.length ? ` ${v('Liberi', 'Libera')} la strada ${join([...new Set(freed)].slice(0, 2).map((x) => (x === 'b' ? "all'alfiere" : x === 'q' ? 'alla donna' : 'alla torre')))}.` : '';
    const chal = hits.find((s) => B[s]?.toLowerCase() === 'p' && colorOf(B[s]) === foe && [...CENTER, 26, 29, 34, 37].includes(s));
    if (!q) {
      if (CENTER.includes(to) && no <= 15) add(64, 'center', `${v('occupi', 'occupa')} il centro con un pedone.${free}`);
      else if (chal !== undefined && no <= 20) add(60, 'challenge', `${v('metti', 'mette')} in discussione il ${v('suo', 'tuo')} pedone in ${sqName(chal)}.${free}`, [{ from: to, to: chal, kind: 'info' }]);
      else if (early && freed.some((x) => x !== 'r')) add(48, 'opens', free.trim());
      const prop = hits.find((s) => B[s] && colorOf(B[s]) === c && CENTER.includes(s) && B[s].toLowerCase() === 'p');
      if (prop !== undefined && no <= 15) add(55, 'props', `${v('sostieni', 'sostiene')} il pedone in ${sqName(prop)}.`);
      const deny = hits.find((s) => !B[s] && attackers(B, s, foe).some((i) => 'nb'.includes(B[i].toLowerCase())) && (row(s) === (c === 'w' ? 4 : 3)));
      if (deny !== undefined && [0, 1, 6, 7].includes(file(to))) { const who = B[attackers(B, deny, foe).find((i) => 'nb'.includes(B[i].toLowerCase()))!]; add(46, 'deny', `${v('togli', 'toglie')} la casa ${sqName(deny)} ${al2(who, !mine)}.`, [{ sq: deny, kind: 'info' }]); }
      const k = kingSq(B, c), home = c === 'w' ? 7 : 0;
      if (row(k) === home && file(k) >= 6 && file(to) >= 6 && row(from) === home + up && !gives) add(36, 'air', `${v('dai', 'dà')} una casa di fuga al re: niente matti sull'ultima traversa.`);
      if (passed(B, to) && no > 15 && !uci[4]) add(end ? 66 : 47, 'passed', `${v('spingi', 'spinge')} il pedone passato: nessun pedone può più fermarlo, mancano ${c === 'w' ? row(to) : 7 - row(to)} passi alla promozione.`.replace('mancano 1 passi', 'manca un passo'));
      else if (end && !uci[4]) add(24, 'push', `${v('guadagni', 'guadagna')} spazio con il pedone.`);
    }
  }
  const home = c === 'w' ? 7 : 0;
  if ((t === 'n' || t === 'b') && row(from) === home && no <= 20) {
    const eyes = attacksFrom(B, to).filter((s) => CENTER.includes(s)), weak = c === 'w' ? 13 : 53, kf = kingSq(B, foe);
    const road = [5, 6].map((f) => home * 8 + f), path = B[home * 8 + 4]?.toLowerCase() === 'k' && B[home * 8 + 7]?.toLowerCase() === 'r' && road.every((s) => !B[s]) && road.some((s) => A[s]);
    const tail = path ? ` E ${v('puoi', 'può')} arroccare.` : '';
    if (t === 'n') add(63, 'develop', file(to) === 0 || file(to) === 7 ? `${v('sviluppi', 'sviluppa')} il cavallo, anche se dal bordo controlla poche case.${tail}` : `${v('sviluppi', 'sviluppa')} il cavallo${eyes.length ? ` verso il centro: da qui controlla ${join(eyes.map(sqName).sort())}` : ''}.${tail}`);
    else if (attacksFrom(B, to).includes(weak) && kf === (c === 'w' ? 4 : 60)) add(65, 'develop', `${v('sviluppi', 'sviluppa')} l'alfiere e ${v('punti', 'punta')} ${sqName(weak)}, la casa più debole accanto al re.${tail}`, [{ from: to, to: weak, kind: 'info' }]);
    else add(63, 'develop', [9, 14, 49, 54].includes(to) ? `${v('metti', 'mette')} l'alfiere in fianchetto: da qui comanda la diagonale lunga.${tail}` : `${v('sviluppi', 'sviluppa')} l'alfiere${reach(B, to) >= 7 ? ` su una diagonale attiva` : ''}.${tail}`);
  }
  if (t === 'r' && !q) {
    if (!pawnsOn(B, file(to)) && file(to) !== file(from)) add(57, 'file', `${v('porti', 'porta')} la torre sulla colonna aperta, dove può entrare.`);
    else if (!pawnsOn(B, file(to), c) && file(to) !== file(from)) add(50, 'file', `${v('metti', 'mette')} la torre su una colonna senza ${v('tuoi', 'suoi')} pedoni: preme ${v('sui suoi', 'sui tuoi')}.`);
    if (row(to) === (c === 'w' ? 1 : 6) && row(from) !== row(to)) add(61, 'seventh', `la torre entra in ${c === 'w' ? 'settima' : 'seconda'} traversa, in mezzo ai ${v('suoi', 'tuoi')} pedoni.`);
  }
  const mid = (s: number) => Math.max(Math.abs(row(s) - 3.5), Math.abs(file(s) - 3.5));
  if (t === 'k' && end && !checked && !q && !B.some((x) => x === (foe === 'w' ? 'Q' : 'q')) && mid(to) < mid(from)) add(53, 'king', `nel finale il re è un pezzo forte: ${v('lo porti', 'lo porta')} verso il centro.`);
  if (t !== 'k' && t !== 'p' && !q) {
    const r0 = reach(A, from), r1 = reach(B, to);
    if (r1 >= r0 + 3) add(32, 'active', `da qui ${il(p)} controlla ${r1} case invece di ${r0}.`);
    const kf = kingSq(B, foe);
    if ('nq'.includes(t) && !early && distance(to, kf) <= 3 && distance(from, kf) > 3) add(34, 'near', `${v('avvicini', 'avvicina')} ${il(p)} al ${v('suo', 'tuo')} re.`);
  }
  return out.sort((x, y) => y.w - x.w);
}
const apply1 = (fen: string, uci: string) => { try { const c = new Chess(fen); c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] ?? 'q' }); return c.fen(); } catch { return fen; } };

/** I difetti posizionali: servono quando una mossa peggiora la partita senza perdere subito materiale. */
export function flaws(fen: string, uci: string, me: Color, own: string | null): Idea[] {
  const A = parseBoard(fen), B = applyUci(A, uci), from = sqIdx(uci.slice(0, 2)), to = sqIdx(uci.slice(2, 4)), p = A[from], out: Idea[] = [];
  if (!p) return out;
  const c = colorOf(p), mine = c === me, v = (a: string, b: string) => (mine ? a : b), t = p.toLowerCase(), no = +(fen.split(' ')[5] ?? 1), rights = fen.split(' ')[2], home = c === 'w' ? 7 : 0, castle = t === 'k' && Math.abs(file(from) - file(to)) === 2;
  const add = (w: number, k: string, text: string) => out.push({ w, k, text: cap(text), shapes: [] });
  const asleep = [1, 2, 5, 6].filter((f) => B[home * 8 + f] && colorOf(B[home * 8 + f]) === c && 'nb'.includes(B[home * 8 + f].toLowerCase())).length;
  if (t === 'k' && !castle && (c === 'w' ? /[KQ]/ : /[kq]/).test(rights)) add(70, 'rights', `muovendo il re ${v('perdi', 'perde')} il diritto di arroccare.`);
  if (t === 'q' && no <= 8 && asleep >= 3) add(60, 'queen', `la donna esce presto: ${v('lui la può', 'la puoi')} attaccare sviluppando i pezzi, e intanto ${asleep} dei ${v('tuoi', 'suoi')} pezzi leggeri dormono.`);
  if (own && own.slice(2, 4) === uci.slice(0, 2) && no <= 10 && asleep >= 2 && t !== 'p') add(55, 'twice', `${v('muovi', 'muove')} due volte lo stesso pezzo mentre ${asleep} pezzi leggeri aspettano ancora di uscire.`);
  const k = kingSq(B, c);
  if (t === 'p' && file(to) >= 5 && file(k) >= 6 && row(k) === home && heavyMaterial(B) > 30 && row(from) === home + (c === 'w' ? -1 : 1)) add(50, 'shield', `${v('muovi', 'muove')} un pedone davanti al re, e quelle case non si difendono più da sole.`);
  if (t === 'n' && (file(to) === 0 || file(to) === 7)) add(40, 'rim', `sul bordo il cavallo controlla al massimo ${reach(B, to) || 1} case: al centro ne avrebbe otto.`.replace('al massimo 1 case', 'una casa sola'));
  if (no <= 12 && asleep >= 2 && t === 'p' && [0, 7].includes(file(to))) add(38, 'slow', `${v('spendi', 'spende')} una mossa di pedone di lato con ${asleep} pezzi leggeri ancora fermi.`);
  if ('nbrq'.includes(t) && reach(B, to) <= reach(A, from) - 3) add(30, 'passive', `${il(p)} era più attiv${o(p, 'o', 'a')} dove stava: controllava ${reach(A, from)} case, ora ${reach(B, to)}.`);
  return out.sort((x, y) => y.w - x.w);
}
