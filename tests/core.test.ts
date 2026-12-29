import { blocks, request, SAFE, word, written } from '../src/core/voices';
import { aloud, breaths, CAST, delivery, line, sentences, WHO } from '../src/core/cast';
import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { apply, bestCaptureOf, exchange, hanging, openedLines, parseBoard, pinsBy, sqIdx, sqName } from '../src/core/board';
import { readShare } from '../src/core/chesscom';
import { BASICS, basicFen, compare, ilPc, light, mood, type Item } from '../src/core/coach';
import { badHabits, spots } from '../src/core/home';
import { analyze, causeOf, gameFromPgn, humanMove, parsePgn, splitPgns, type Game } from '../src/core/game';
import { openingAt } from '../src/core/openings';
import { answer, readMove } from '../src/core/chat';
import { quiz, spoken } from '../src/core/tutor';
import { headline, itSan, note, quiet, sayMove, walk } from '../src/core/words';
import { inWords } from '../src/core/names';
import { ideas, mateThreat, passed } from '../src/core/why';

const after = (moves: string) => {
  const c = new Chess();
  moves.split(' ').forEach((m) => c.move(m));
  return c.fen();
};

describe('scacchiera', () => {
  it('conta gli scambi fino in fondo', () => {
    const b = parseBoard('4k3/8/3p4/4p3/8/5N2/8/4K3 w - - 0 1');
    expect(exchange(b, sqIdx('f3'), sqIdx('e5'))).toBe(-2); // cavallo per pedone difeso
    expect(bestCaptureOf(parseBoard('4k3/8/8/4p3/8/5N2/8/4K3 w - - 0 1'), sqIdx('e5'))?.gain).toBe(1);
  });
  it('un pezzo inchiodato non riprende', () => {
    // il cavallo d7 difenderebbe e5, ma è inchiodato sul re dalla torre
    const b = parseBoard('3k4/3n4/8/4p3/8/5N2/8/3RK3 w - - 0 1');
    expect(exchange(b, sqIdx('f3'), sqIdx('e5'))).toBe(1);
  });
  it('vede la linea aperta da un pezzo che si sposta', () => {
    const A = parseBoard('3q3k/8/5n2/8/7B/8/8/K7 b - - 0 1');
    const l = openedLines(A, apply(A, sqIdx('f6'), sqIdx('e4')), sqIdx('f6'));
    expect(l.map((x) => [sqName(x.slider), sqName(x.target)])).toContainEqual(['h4', 'd8']);
  });
  it('trova le inchiodature', () => {
    const b = parseBoard('3qk3/8/5n2/6B1/8/8/8/4K3 w - - 0 1');
    expect(pinsBy(b, sqIdx('g5')).map((p) => sqName(p.behind))).toEqual(['d8']);
  });
  it('non segnala pezzi al sicuro', () => expect(hanging(parseBoard(new Chess().fen()), 'w')).toEqual([]));
});

describe('perché', () => {
  it('riconosce la presa avvelenata', () => {
    const f = after('d4 d5 Nc3 b5 Nxb5 c6 Nc3 e5 e3 Bb4 f4 exd4 Qxd4 c5 Qxg7 Kd7 a3 Bxc3+ bxc3 Ne7');
    const A = parseBoard(f), c = new Chess(f);
    c.move('Qxh8');
    const k = causeOf(A, 'g7h8', parseBoard(c.fen()), [{ pv: ['d8h8'], ev: { cp: -500 } }], { cp: -500 }, 'w');
    expect(k).toMatchObject({ t: 'poison', took: 'r' });
  });
  it('riconosce la forchetta di pedone', () => {
    const f = after('e3 d5 Nf3 f6 Bb5+ c6 Bd3 e5'), c = new Chess(f);
    c.move('O-O');
    expect(causeOf(parseBoard(f), 'e1g1', parseBoard(c.fen()), [{ pv: ['e5e4'], ev: { cp: -300 } }], { cp: -300 }, 'w').t).toBe('fork');
  });
  it('propone la mossa più semplice solo se vale quasi uguale', () => {
    const f = new Chess().fen();
    expect(humanMove(f, [{ pv: ['a2a3'], ev: { cp: 30 } }, { pv: ['g1f3'], ev: { cp: 25 } }], 'w')).toMatchObject({ simple: true, line: { pv: ['g1f3'] } });
    expect(humanMove(f, [{ pv: ['a2a3'], ev: { cp: 300 } }, { pv: ['g1f3'], ev: { cp: 25 } }], 'w')!.simple).toBe(false);
  });
});

describe('PGN', () => {
  it('sopporta commenti, varianti e testo intorno', () => {
    const p = parsePgn('[White "A"]\n[Result "0-1"]\n\n1. f3 {[%clk 0:09:58]} e5 $6 {[%clk 0:09:50.5]} (1... d5 2. e4) 2. g4?? Qh4# 0-1\nche partita assurda');
    expect(p.moves.map((m) => m.san)).toEqual(['f3', 'e5', 'g4', 'Qh4#']);
    expect(p.clocks[1]).toBe(590.5);
    expect(p.result).toBe('0-1');
  });
  it('divide più partite incollate', () => expect(splitPgns('[White "A"]\n\n1. e4 e5 1-0\n\n\n[White "B"]\n\n1. d4 d5 0-1\n')).toHaveLength(2));
  it('sa da che parte stai', () => {
    const g = gameFromPgn('[White "Anna"]\n[Black "Bruno"]\n[Result "0-1"]\n[Link "https://www.chess.com/game/live/123456789"]\n\n1. f3 e5 2. g4 Qh4# 0-1', 'bruno');
    expect(g).toMatchObject({ id: 'c123456789', me: 'b', outcome: 'win' });
  });
  it('legge il testo di condivisione di chess.com', () =>
    expect(readShare("Dai un'occhiata a questo video di #scacchi: Anna vs Bruno_98 - https://www.chess.com/live/game/188218137186")).toEqual({ id: 'c188218137186', names: ['Anna', 'Bruno_98'] }));
});

describe('parole', () => {
  it('traduce le sigle dei pezzi', () => expect(itSan('Nxf7+')).toBe('Cxf7+'));
  it('racconta le mosse', () => expect(sayMove(after('e4 d5'), 'e4d5', 'b')).toBe('Il suo pedone prende il tuo pedone in d5'));
  it('riconosce le aperture', () => expect(openingAt(after('e4 e5 Nf3 Nf6'))?.family).toBe('Difesa russa (Petrov)'));
});

describe('istruttore', () => {
  const game = (i: number, end: number, outcome: Game['outcome']): Game => ({ id: 'g' + i, pgn: '', end, timeClass: 'rapid', rated: true, white: 'a', black: 'b', wr: 300, br: 300, result: '', me: 'w', outcome });
  it('ferma dopo due sconfitte di fila, ma non il giorno dopo', () => {
    const t = 1.79e9, m = mood([game(1, t, 'loss'), game(2, t + 900, 'loss')])!;
    expect(light(m, t + 1200).color).toBe('red');
    expect(light(m, t + 90000).color).toBe('green');
  });
  it('crea finali legali', () => {
    for (const b of BASICS) for (let i = 0; i < 40; i++) {
      const c = new Chess(basicFen(b.pieces));
      expect(c.isGameOver()).toBe(false);
      expect(c.inCheck()).toBe(false);
    }
  });
  it('mette l’articolo giusto davanti alle percentuali', () => expect([0, 0.08, 0.4, 0.8].map(ilPc)).toEqual(['lo 0%', "l'8%", 'il 40%', "l'80%"]));
  it('confronta le partite vecchie con le recenti solo se sono distanti', async () => {
    const eng = { go: async (fen: string) => ({ fen, depth: 1, lines: [{ pv: [new Chess(fen).moves({ verbose: true })[0].lan], ev: { cp: 0 } }] }) };
    const a = await analyze({ id: 'x', pgn: '1. e4 e5 2. Nf3 Nc6 1-0' }, eng);
    const at = (d: number, i: number): Item => ({ g: game(i, 1.79e9 + d * 86400 + i, 'win'), a });
    const near = Array.from({ length: 12 }, (_, i) => at(0, i));
    expect(compare(near)).toBeNull();
    expect(compare([...near, ...Array.from({ length: 12 }, (_, i) => at(30, i))])).not.toBeNull();
  });
  it('trova la stessa mossa d’apertura sbagliata più volte', async () => {
    const gs = Array.from({ length: 4 }, (_, i) => ({ ...game(i, 1.79e9 + i, 'loss'), me: 'b' as const, pgn: '[White "a"]\n\n1. e4 {[%clk 0:09:59]} e5 {[%clk 0:09:58]} 2. Qh5 g6 3. Qxe5+ Be7 0-1' }));
    expect(spots(gs)[0]).toMatchObject({ n: 4, me: 'b' });
    const eng = { go: async (fen: string) => ({ fen, depth: 1, lines: [{ pv: [fen.includes('ppp1ppp/8/4p2Q') ? 'b8c6' : 'a2a3'], ev: { cp: fen.includes('6p1/4p2Q') ? 500 : 0 } }] }) };
    expect((await badHabits(gs, eng))[0]).toMatchObject({ best: 'b8c6', usual: { san: 'g6', n: 4 } });
  });
});

describe('istruttore a voce', () => {
  const eng = { go: async (fen: string) => ({ fen, depth: 1, lines: [{ pv: [new Chess(fen).moves({ verbose: true })[0].lan], ev: { cp: 0 } }] }) };
  const ctx = (fen: string, quiz: string | null = null) => ({ fen, me: 'w' as const, eng, a: null, ply: 0, g: null, quiz, habits: [], mood: null, profile: null, goal: 1000 });
  it('pronuncia le mosse a parole', () => {
    expect(spoken('Meglio Cxf7+, non O-O.')).toBe('Meglio cavallo prende in f 7, scacco, non arrocco corto.');
    expect(spoken("C'è un alfiere in b4 e tu hai 5 pezzi")).toBe("C'è un alfiere in b 4 e tu hai 5 pezzi");
  });
  it('capisce le mosse dette in italiano', () => {
    const f = new Chess().fen();
    expect(['cavallo in f3', 'Cf3', 'e4', 'pedone d 4', 'cavallo c3'].map((t) => readMove(f, t))).toEqual(['g1f3', 'g1f3', 'e2e4', 'd2d4', 'b1c3']);
    expect(readMove(f, 'che bella giornata')).toBeNull();
  });
  it('spiega perché non si può arroccare', async () => {
    expect((await answer('posso arroccare?', ctx('4k3/8/8/8/2b5/8/8/4K2R w K - 0 1')))?.text).toMatch(/f1.*alfiere in c4/);
    expect((await answer('posso arroccare?', ctx('4k3/8/8/8/8/8/8/4K2R w K - 0 1')))?.text).toMatch(/^Sì/);
  });
  it('durante una domanda non rivela la soluzione', async () => expect((await answer('cosa dovrei fare?', ctx(new Chess().fen(), 'INDIZIO')))?.text).toContain('INDIZIO'));
  it('le domande che non sa le lascia a Claude', async () => expect(await answer('chi era Bobby Fischer?', ctx(new Chess().fen()))).toBeNull());
});

describe('compagnia', () => {
  const pick = (_: string, xs: string[]) => xs[0];
  it('pronuncia le case per esteso e divide le frasi lunghe', () => {
    expect(aloud('In partita hai preso con Dxh8.')).toBe('In partita hai preso con donna prende in acca otto.');
    expect(aloud('Vai a casa, è gratis.')).toBe('Vai a casa, è gratis.');
    const long = 'Se prendi in d5 col cavallo, lui riprende con la donna, poi tu la attacchi con l’altro cavallo, e intanto hai guadagnato un tempo per arroccare corto prima di lui.';
    expect(sentences(long).length).toBeGreaterThan(1);
    expect(sentences(long).join(' ')).toBe(aloud(long));
    expect(sentences('Bene. Sì! Perché?')).toEqual(['Bene.', 'Sì!', 'Perché?']);
  });
  it('alle voci naturali arrivano frasi intere, mai spezzate a metà', () => {
    const t = 'Il tuo pedone in e5 era attaccato. Meglio cavallo in c6. Difendi il pedone. '.repeat(9), b = breaths(t);
    expect(b.join(' ')).toBe(aloud(t));
    for (const x of b) (expect(x.length).toBeLessThan(430), expect(x).toMatch(/\.$/));
    expect(breaths('Bene. Sì! Perché?')).toEqual(['Bene. Sì! Perché?']);
  });
  it('scrive in lettere i numeri per le voci nuove', () => {
    expect([1, 21, 28, 23, 100, 108, 180, 999, 1000, 1500, 2023].map(word)).toEqual(['uno', 'ventuno', 'ventotto', 'ventitré', 'cento', 'centootto', 'centottanta', 'novecentonovantanove', 'mille', 'millecinquecento', 'duemilaventitré']);
    expect(written('Precisione 87,5%: vantaggio +1,08, poi −3.')).toBe('Precisione ottantasette virgola cinque per cento: vantaggio più uno virgola zero otto, poi meno tre.');
    expect(written('Hai 1.250 punti, alle 21:30 perdi 3-1.')).toBe('Hai milleduecentocinquanta punti, alle ventuno e trenta perdi tre a uno.');
    expect(written('Meglio cavallo in f3 — l’unica.')).toBe("Meglio cavallo in effe tre, l'unica.");
    expect(written('Bella vittoria contro shlok123az.')).toBe('Bella vittoria contro shlok centoventitré az.');
    for (const w of WHO) for (const s of [CAST[w].sample, ...Object.values(CAST[w].says).flat()]) expect(written(s)).not.toMatch(/[\d’«»–—]/);
  });
  it('i blocchi non perdono parole e non lasciano sole le parole corte', () => {
    const t = 'Corretto. Il tuo pedone in e5 era attaccato. Meglio cavallo in c6. Difendi il pedone. '.repeat(9), b = blocks(t);
    expect(b.join(' ')).toBe(written(t));
    expect(b[0].length).toBeLessThan(200);
    for (const x of b) expect(x.split(' ').length).toBeGreaterThan(2);
    expect(blocks('Corretto.')).toEqual(['Corretto.']);
  });
  it('ogni ricetta resta nei limiti, e con una voce scelta a mano non la snatura', () => {
    for (const w of WHO) for (const m of ['calma', 'giusta', 'vivace'] as const) for (const sc of ['loss', 'win', 'chat', 'wow'] as const) for (const r of [0.8, 1.05, 1.4]) {
      const q = request('Tre parole qui.', w, sc, r, m);
      for (const [k, v] of Object.entries(q.controls)) (expect(v).toBeGreaterThanOrEqual(SAFE[k][0]), expect(v).toBeLessThanOrEqual(SAFE[k][1]));
      const o = request('Tre parole qui.', w, sc, r, m, 'willow');
      expect(o.speaker_mode).toBe('reference');
      expect(o.speaker_embedding_id).toBe('willow');
      for (const k of Object.keys(o.controls)) expect(k).not.toMatch(/^(identity|pitch|texture|room)/);
    }
    expect(request('Corretto.', 'ottone', 'yes', 1.05).speaker_mode).toBe('reference');
  });
  it('dà la parola a chi serve, o sempre allo stesso', () => {
    expect(line('tutti', 'loss', 'Persa.', pick).by).toBe('bruma');
    expect(line('tutti', 'wow', 'Esatto.', pick).by).toBe('pepe');
    expect(line('ottone', 'wow', 'Esatto.', pick)).toEqual({ by: 'ottone', scene: 'wow', text: 'Notevole. Esatto.' });
    for (const w of WHO) for (const xs of Object.values(CAST[w].says)) for (const s of xs) expect(s).toMatch(/[.!?]$/);
  });
  it('Bruma resta la più lenta e Pepe il più svelto', () => {
    const v = WHO.map((w) => [w, delivery(w, 'chat', 1.05).speed] as const).sort((a, b) => a[1] - b[1]);
    expect(v[0][0]).toBe('bruma');
    expect(v[4][0]).toBe('pepe');
  });
});

describe('a cosa serve una mossa', () => {
  const start = new Chess().fen(), kinds = (f: string, u: string, me: 'w' | 'b' = 'w') => ideas(f, u, me).map((x) => x.k);
  it('sviluppo, centro, arrocco', () => {
    expect(ideas(start, 'g1f3', 'w')[0].text).toBe('Sviluppi il cavallo verso il centro: da qui controlla d4 ed e5.');
    expect(ideas(start, 'e2e4', 'b')[0].text).toMatch(/^Occupa il centro con un pedone\. Libera la strada/);
    expect(kinds(after('e4 e5 Nf3 Nc6 Bc4 Bc5'), 'e1g1')).toEqual(['castle']);
    expect(ideas(after('e4 e5 Nf3 Nc6'), 'f1c4', 'w')[0].text).toContain('la casa più debole');
  });
  it('minaccia di matto, doppio attacco, pezzo gratis', () => {
    expect(mateThreat(after('e4 e5 Bc4 Nc6 Qh5'))).toBe('h5f7');
    expect(kinds(after('e4 e5 Bc4 Nc6'), 'd1h5')[0]).toBe('mate-threat');
    expect(kinds('4k3/8/8/3p4/8/8/8/R3K3 w - - 0 30', 'a1a5')).not.toContain('fork');
    expect(ideas('4k3/8/8/3n4/8/8/8/3RK3 w - - 0 30', 'd1d5', 'w')[0].text).toBe('Prendi il suo cavallo gratis: nessuno può riprendere.');
  });
  it('una difesa apparente durante uno scacco non è una difesa', () => {
    // la torre in a8 è attaccata; lo scacco non la difende
    expect(ideas('r3k3/8/8/8/8/8/4q3/R5K1 b - - 0 30', 'e2e1', 'b').map((x) => x.k)).not.toContain('covers');
  });
  it('pedone passato', () => {
    expect(passed(parseBoard('4k3/8/8/3P4/8/8/8/4K3 w - - 0 1'), sqIdx('d5'))).toBe(true);
    expect(passed(parseBoard('4k3/2p5/8/3P4/8/8/8/4K3 w - - 0 1'), sqIdx('d5'))).toBe(false);
  });
  it('le mosse a parole', () => {
    expect(inWords(start, 'g1f3')).toBe('Cavallo in f3');
    expect(inWords(after('e4 d5'), 'e4d5')).toBe('Pedone e4 prende in d5');
    expect(inWords(after('e4 e5 Nf3 Nc6 Bc4 Bc5'), 'e1g1')).toBe('Arrocco corto');
    expect(inWords('4k3/8/8/8/8/4K3/8/R6R w - - 0 1', 'a1d1')).toBe('Torre a1 in d1');
  });
  it('una sequenza finisce quando finiscono le prese, e fa il conto', () => {
    const f = after('e4 d5 exd5 Qxd5 Nc3 Qxg2');
    expect(quiet(f, ['f1g2', 'c8h3', 'g2h3', 'a7a6'], 1)).toEqual(['f1g2']);
    const w = walk({ label: '', start: f, ucis: ['f1g2'], tone: 'good' }, 'w');
    expect(w.steps[0].text).toContain('prende la sua donna in g2');
    expect(w.end).toBe('Conto finale: guadagni 9 punti.');
  });
});

describe('ogni mossa ha la sua spiegazione', () => {
  const pick = (_: string, xs: string[]) => xs[0];
  it('mosse buone, errori e domanda per riprovare', async () => {
    const eng = { go: async (fen: string) => ({ fen, depth: 1, lines: [{ pv: [fen.includes('ppp1ppp/8/4p2Q') ? 'b8c6' : 'a2a3'], ev: { cp: fen.includes('6p1/4p2Q') ? 500 : 0 } }] }) };
    const a = await analyze({ id: 'x', pgn: '1. e3 e5 2. Qh5 g6 3. Qxe5+ Be7 4. Qxh8 1-0' }, eng);
    for (let i = 1; i <= a.plies.length; i++) {
      const n = note(a, i, 'b');
      expect(n.text.length).toBeGreaterThan(0);
      expect(n.text.join(' ')).not.toMatch(/undefined|null|NaN| {2}/);
      expect(headline(a, i)).toMatch(/ (è|va) /);
    }
    const q = quiz(a, 4, 'b', pick);
    expect(q.question).toMatch(/\?/);
    expect(q.hint.text.length).toBeGreaterThan(10);
  });
});

