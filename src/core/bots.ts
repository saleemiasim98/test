// I soci del circolo: avversari con un livello e un carattere. Il livello viene da quanto vedono e da quanto si distraggono.
import { Chess } from 'chess.js';
import { attacksFrom, colorOf, kingSq, other, parseBoard, apply, sqIdx, val } from './board';
import type { Analyst } from './engine';

export type Style = 'caso' | 'preda' | 'donna' | 'cavalli' | 'assalto' | 'muro' | 'cambi' | 'pari';
export type Bot = { id: string; name: string; elo: number; style: Style; bio: string; hi: string; win: string; lose: string; draw: string; take?: string };
export const BOTS: Bot[] = [
  { id: 'nino', name: 'Nino', elo: 250, style: 'caso', bio: 'Ha imparato ieri. Muove quello che gli piace.', hi: 'Il cavallo è quello che salta, vero?', win: 'Ho vinto? Davvero?', lose: 'Bella! Mi insegni come hai fatto?', draw: 'Pari! È una cosa buona?' },
  { id: 'lia', name: 'Lia', elo: 400, style: 'preda', bio: 'Mangia tutto quello che vede. Non guarda cosa resta scoperto.', hi: 'Se lo lasci lì, io lo prendo.', win: 'Che scorpacciata.', lose: 'Ho mangiato troppo in fretta.', draw: 'Finito tutto, siamo pari.', take: 'Mio.' },
  { id: 'gino', name: 'Gino', elo: 550, style: 'donna', bio: 'Donna fuori alla seconda mossa, sempre. Punta al matto del barbiere.', hi: 'Occhio a f7. Io ti ho avvisato.', win: 'La donna risolve tutto.', lose: 'La prossima volta la tengo a casa. Forse.', draw: 'Mi è mancato un soffio.' },
  { id: 'marta', name: 'Marta', elo: 700, style: 'cavalli', bio: 'Salta ovunque e cerca forchette. I cavalli non li cambia mai volentieri.', hi: 'I miei cavalli hanno voglia di correre.', win: 'Forchetta servita.', lose: 'Mi hai lasciata a piedi.', draw: 'Cavalli stanchi. Va bene così.' },
  { id: 'remo', name: 'Remo', elo: 850, style: 'assalto', bio: 'Tutto verso il re, anche quando non conviene. Mette paura, ma lascia buchi.', hi: 'Io attacco. Tu cosa fai?', win: 'Chi attacca si diverte.', lose: 'Ho finito i pezzi prima del coraggio.', draw: 'Questa era mia.' },
  { id: 'ada', name: 'Ada', elo: 1000, style: 'pari', bio: 'Gioca semplice e regala poco. Per batterla serve un piano.', hi: 'Buona partita. Pensa con calma.', win: 'Ordine e pazienza.', lose: 'Meritata. Complimenti.', draw: 'Giusto così.' },
  { id: 'dario', name: 'Dario', elo: 1200, style: 'cambi', bio: 'Cambia tutto e ti porta nel finale, dove si trova come a casa.', hi: 'Meno pezzi, meno rumore.', win: 'Nel finale non si scappa.', lose: 'Mi hai battuto a casa mia.', draw: 'Restano i re. Stretta di mano.' },
  { id: 'irene', name: 'Irene', elo: 1400, style: 'muro', bio: 'Una fortezza. Aspetta che sia tu a esagerare.', hi: 'Prego, vieni avanti.', win: 'Non avevo fretta.', lose: 'Hai trovato la crepa.', draw: 'Il muro ha retto.' },
  { id: 'sandro', name: 'Sandro', elo: 1700, style: 'assalto', bio: 'Attacca sul serio: prima prepara, poi colpisce.', hi: 'Tieni d’occhio il re.', win: 'Era preparata da dieci mosse.', lose: 'Ottima difesa. Raro vederla.', draw: 'Hai chiuso bene.' },
  { id: 'clelia', name: 'Clelia', elo: 2000, style: 'pari', bio: 'La presidente del circolo. Vede quasi tutto.', hi: 'Vediamo cosa sai fare.', win: 'Torna quando vuoi.', lose: 'Me ne ricorderò.', draw: 'Una patta con me vale molto.' },
  { id: 'motore', name: 'Il motore', elo: 3200, style: 'pari', bio: 'Stockfish al massimo di questo dispositivo. Nessuno lo batte.', hi: 'Pronto.', win: 'Fine.', lose: 'Impossibile. Ricontrollo.', draw: 'Patta.' },
];

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export function strength(elo: number) {
  const t = Math.max(0, Math.min(1, (elo - 200) / 1800));
  if (elo >= 3000) return { nodes: 900000, multipv: 1, temp: 0, slip: 0 };
  return { nodes: Math.round(400 * Math.pow(100, t)), multipv: Math.round(lerp(10, 4, t)), temp: 330 * Math.pow(0.045, t), slip: 0.42 * Math.pow(1 - t, 1.6) };
}

/** Quanto una mossa piace a questo carattere, in centesimi di pedone. */
function taste(style: Style, fen: string, uci: string, ply: number): number {
  const b = parseBoard(fen), f = sqIdx(uci.slice(0, 2)), t = sqIdx(uci.slice(2, 4)), p = b[f].toLowerCase(), me = colorOf(b[f]), took = val(b[t]);
  if (style === 'preda') return took * 45;
  if (style === 'donna') return p === 'q' && ply < 14 ? 130 : 0;
  if (style === 'cavalli') return p === 'n' ? 60 : took === 3 ? -20 : 0;
  if (style === 'cambi') return took >= 3 && took === val(b[f]) ? 70 : 0;
  if (style === 'muro') return p === 'p' && !took ? 22 : took ? -18 : 0;
  if (style === 'assalto') {
    const a = apply(b, f, t, uci[4]), k = kingSq(a, other(me)), near = attacksFrom(a, t).filter((s) => Math.max(Math.abs((s >> 3) - (k >> 3)), Math.abs((s & 7) - (k & 7))) <= 1).length;
    return near * 22 + (attacksFrom(a, t).includes(k) ? 40 : 0);
  }
  return 0;
}

export async function think(fen: string, elo: number, style: Style, eng: Analyst, ply = 0, rnd: () => number = Math.random): Promise<string | null> {
  const legal = new Chess(fen).moves({ verbose: true });
  if (!legal.length) return null;
  const s = strength(elo), uciOf = (m: (typeof legal)[0]) => m.from + m.to + (m.promotion ?? '');
  if (legal.length > 1 && rnd() < s.slip) {
    // distrazione: una mossa qualsiasi, ma dal sapore umano (prende, sviluppa, dà scacco)
    const w = legal.map((m) => 1 + (m.captured ? 2 : 0) + (m.san.includes('+') ? 1.5 : 0) + (ply < 16 && 'nb'.includes(m.piece) ? 1 : 0) + Math.max(0, taste(style, fen, uciOf(m), ply)) / 60 - (m.promotion && m.promotion !== 'q' ? 0.95 : 0));
    let r = rnd() * w.reduce((a, b) => a + b, 0);
    return uciOf(legal.find((_, i) => (r -= w[i]) <= 0) ?? legal[0]);
  }
  const { lines } = await eng.go(fen, { nodes: s.nodes, multipv: s.multipv });
  if (!lines.length) return uciOf(legal[0]);
  if (!s.temp) return lines[0].pv[0];
  const k = fen.split(' ')[1] === 'w' ? 1 : -1, soft = Math.max(0.15, 1 - (elo - 200) / 2100);
  const v = lines.map((l) => Math.max(-1500, Math.min(1500, l.ev.cp * k)) + taste(style, fen, l.pv[0], ply) * soft), top = Math.max(...v), w = v.map((x) => Math.exp((x - top) / s.temp));
  let r = rnd() * w.reduce((a, b) => a + b, 0);
  return (lines.find((_, i) => (r -= w[i]) <= 0) ?? lines[0]).pv[0];
}

/** Toglie pezzi all'avversario per dare un vantaggio di partenza. */
export const ODDS = [['', 'Nessuno'], ['n', 'Cavallo'], ['r', 'Torre'], ['q', 'Donna']] as const;
export function oddsFen(odds: string, me: 'w' | 'b'): string | null {
  if (!odds) return null;
  const at: Record<string, number> = { n: 1, r: 0, q: 3 }, rows = ['rnbqkbnr', 'RNBQKBNR'], i = me === 'w' ? 0 : 1, x = rows[i].split('');
  x[at[odds]] = '1';
  rows[i] = x.join('');
  const castle = odds === 'r' ? (me === 'w' ? 'KQk' : 'Kkq') : 'KQkq';
  return `${rows[0]}/pppppppp/8/8/8/8/PPPPPPPP/${rows[1]} w ${castle} - 0 1`;
}
