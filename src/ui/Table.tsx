// Il tavolo da gioco: contro i soci del circolo, con l'istruttore accanto, o in due sullo stesso schermo.
import { Chess } from 'chess.js';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { hanging, other, parseBoard, sqIdx, type Color } from '../core/board';
import { BOTS, ODDS, oddsFen, think, type Bot } from '../core/bots';
import { getLive, getPool } from '../core/engine';
import { analyze, forSide, isSerious, sanOf, winPct, type Game } from '../core/game';
import { evText, itSan, note, sayMove, type Shape } from '../core/words';
import { localDay } from '../core/progress';
import { addGames, club, go, mark, myLevel, nick, seat, say, type Seat } from '../store';
import { knock, knockSan, stage } from './audio';
import { CAST } from '../core/cast';
import { Avatar } from './Cast';
import { Board } from './Board';
import { clockText, Icon, Medal } from './bits';
import { Pick, Took } from './parts';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const FACE: Record<string, string> = { nino: 'p', lia: 'n', gino: 'q', marta: 'N', remo: 'r', ada: 'B', dario: 'b', irene: 'R', sandro: 'n', clelia: 'Q', motore: 'k', misura: 'K' };
export const botOf = (id: string | null): Bot | null => (id === 'misura' ? { id: 'misura', name: 'Su misura', elo: club.value.adapt || myLevel.value, style: 'pari', bio: 'Si adatta a te: sale quando vinci, scende quando perdi.', hi: 'Trovo il tuo passo.', win: 'La prossima la faccio più facile.', lose: 'Allora alzo un po’.', draw: 'Siamo proprio alla pari.' } : BOTS.find((b) => b.id === id) ?? null);
const CLOCKS: [string, [number, number] | null][] = [['Senza', null], ['3 min', [180, 0]], ['5 min', [300, 0]], ['10 min', [600, 0]], ['15 + 10', [900, 10]]];

export function sit(o: { bot: string | null; me: Color; start?: string; clock?: [number, number] | null; coach?: boolean }) {
  const b = botOf(o.bot), t = (o.clock?.[0] ?? 0) * 1000;
  seat.value = { id: 't' + Date.now(), bot: o.bot, elo: b?.elo ?? 0, me: o.me, start: o.start ?? START, clock: o.clock ?? null, coach: !!o.coach, moves: [], left: [t, t], over: null, at: Date.now() };
  go('gioca/tavolo');
}

export function PlayHub() {
  const near = BOTS.reduce((a, b) => (Math.abs(b.elo - myLevel.value) < Math.abs(a.elo - myLevel.value) ? b : a)).id;
  const [id, setId] = useState(club.value.bots[near] ? near : near), [side, setSide] = useState<'w' | 'x' | 'b'>('x'), [t, setT] = useState('Senza'), [odds, setOdds] = useState(''), [coach, setCoach] = useState<'on' | 'off'>('on');
  const b = botOf(id)!, open = seat.value && !seat.value.over && seat.value.moves.length > 0 ? seat.value : null;
  const start = () => { const me: Color = side === 'x' ? (Math.random() < 0.5 ? 'w' : 'b') : side; sit({ bot: id, me, start: oddsFen(odds, me) ?? undefined, clock: CLOCKS.find((c) => c[0] === t)![1], coach: coach === 'on' }); };
  return (
    <div class="page">
      <header class="head"><h1>Gioca</h1><p class="lead">Undici soci del circolo, dal principiante al motore. Le partite finiscono in archivio e si rivedono come le altre.</p></header>
      {open && <button class="resume" onClick={() => go('gioca/tavolo')}><Board small fen={fenOf(open)} view={open.me} /><span><b>La partita {open.bot ? `con ${botOf(open.bot)?.name}` : 'in due'} è ancora sul tavolo</b><small>{open.moves.length < 3 ? 'Appena cominciata' : `${Math.ceil(open.moves.length / 2)} mosse giocate`}</small></span><Icon n="next" /></button>}
      <div class="lobby">
        <div class="hall"><ul class="club">
          {['misura', ...BOTS.map((x) => x.id)].map((k, i) => { const x = botOf(k)!, r = club.value.bots[k]; return (
            <li key={k}><button class={id === k ? 'on' : ''} aria-pressed={id === k} onClick={() => setId(k)}>
              <Medal p={FACE[k]} tone={i} /><span><b>{x.name}</b><small>{k === 'misura' ? `adesso ${x.elo}` : k === 'motore' ? 'massimo' : `livello ${x.elo}`}{r && <i class="tally">{r[0]} vinte, {r[2]} perse</i>}</small></span>
            </button></li>); })}
        </ul>
      <div class="pair tiles">
        <button class="tile" onClick={() => sit({ bot: null, me: 'w' })}><Icon n="people" /><span><b>In due, qui</b><small>Un solo schermo, la scacchiera si gira a ogni mossa</small></span></button>
        <button class="tile" onClick={() => go('gioca/orologio')}><Icon n="clock" /><span><b>Orologio</b><small>Per giocare su una scacchiera vera</small></span></button>
        <button class="tile" onClick={() => go('analisi')}><Icon n="analisi" /><span><b>Da una posizione</b><small>La componi in Analisi e la giochi da lì</small></span></button>
      </div>
        </div>
        <section class="card setup">
          <div class="vs"><Medal p={FACE[id]} tone={['misura', ...BOTS.map((x) => x.id)].indexOf(id)} big /><div><h2>{b.name}</h2><p>{b.bio}</p></div></div>
          <Pick label="Giochi con" v={side} set={setSide} opts={[['w', 'Bianco'], ['x', 'A caso'], ['b', 'Nero']]} />
          <Pick label="Orologio" v={t} set={setT} opts={CLOCKS.map((c) => [c[0], c[0]])} />
          <Pick label="Vantaggio per te" v={odds} set={setOdds} hint="Il pezzo che l’avversario toglie prima di cominciare." opts={ODDS.map((o) => [o[0], o[1]])} />
          <Pick label="Istruttore accanto" hint="Ti ferma prima di un errore grave, e puoi riprendere le mosse." v={coach} set={setCoach} opts={[['on', 'Sì'], ['off', 'No']]} />
          <button class="btn main wide" onClick={start}>Gioca</button>
        </section>
      </div>
      <p class="soft">I livelli sono indicativi: li abbiamo misurati facendo giocare i soci fra loro e contro Stockfish limitato, e non sono punti di chess.com. Contro persone vere si gioca su chess.com.</p>
    </div>
  );
}
const fenOf = (s: Seat, n = s.moves.length) => { const c = new Chess(s.start); s.moves.slice(0, n).forEach((u) => c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })); return c.fen(); };

export function Table() {
  const s = seat.value;
  if (!s) return <PlayHub />;
  return <Seated key={s.id} s={s} />;
}

type Warn = { uci: string; text: string[]; shapes: Shape[]; head: string };
function Seated({ s }: { s: Seat }) {
  const bot = useMemo(() => botOf(s.bot), [s.id]), two = !bot;
  const c = useMemo(() => { const x = new Chess(s.start); s.moves.forEach((u) => x.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })); return x; }, [s.moves.length, s.id]);
  const fen = c.fen(), turn = c.turn() as Color, over = s.over, me = s.me;
  const [flip, setFlip] = useState(false), [look, setLook] = useState<number | null>(null), [warn, setWarn] = useState<Warn | null>(null), [hint, setHint] = useState<{ shapes: Shape[]; text: string } | null>(null);
  const [win, setWin] = useState(50), [ev, setEv] = useState('0,0'), [threats, setThreats] = useState(true), [quit, setQuit] = useState(false), [now, setNow] = useState(Date.now()), [busy, setBusy] = useState(false);
  const run = useRef(0), t0 = useRef(Date.now());
  const auto: Color = two ? (over ? 'w' : turn) : me, view = flip ? other(auto) : auto;
  const set = (x: Partial<Seat>) => (seat.value = { ...seat.value!, ...x });

  // ---- il tempo
  const ticking = !!s.clock && !over && s.moves.length > 0 && !warn, left = (k: Color) => s.left[k === 'w' ? 0 : 1] - (ticking && turn === k ? now - t0.current : 0);
  useEffect(() => { if (!ticking) return; const t = setInterval(() => setNow(Date.now()), 100); return () => clearInterval(t); }, [ticking]);
  useEffect(() => { if (ticking && left(turn) <= 0) finish(turn === 'w' ? '0-1' : '1-0', 'tempo'); }, [now]);

  const finish = (result: string, how: string) => {
    if (seat.value?.over) return;
    run.current++;
    const names = { [me]: nick.value || 'Tu', [other(me)]: bot?.name ?? 'Tu' }, w = two ? 'Bianco' : names.w, b = two ? 'Nero' : names.b, x = new Chess(s.start);
    seat.value!.moves.forEach((u) => x.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }));
    const outcome = two ? null : result === '1/2-1/2' ? 'draw' : (result === '1-0') === (me === 'w') ? 'win' : 'loss';
    set({ over: `${result} ${how}` });
    knock(outcome === 'loss' ? 'bad' : 'good');
    if (x.history().length >= 4) {
      const day = localDay().replace(/-/g, '.'), head = { Event: 'Partita al circolo', Site: 'Secondo', Date: day, White: w, Black: b, Result: result, ...(s.start !== START && { SetUp: '1', FEN: s.start }), Termination: how };
      const g: Game = { id: s.id, pgn: Object.entries(head).map(([k, v]) => `[${k} "${v}"]`).join('\n') + '\n\n' + body(x, s.start) + ' ' + result, end: Math.floor(Date.now() / 1000), timeClass: 'bot', rated: false, white: w, black: b, result, how, me: two ? null : me, outcome, ...(bot && { [me === 'w' ? 'br' : 'wr']: s.elo }) };
      addGames([g]);
    }
    if (bot) mark((k) => {
      const r = k.bots[bot.id] ?? [0, 0, 0], i = outcome === 'win' ? 0 : outcome === 'draw' ? 1 : 2, n = r.map((v, j) => v + (i === j ? 1 : 0)) as [number, number, number];
      return { bots: { ...k.bots, [bot.id]: n }, ...(bot.id === 'misura' && { adapt: Math.max(200, Math.min(2200, s.elo + (i === 0 ? 60 : i === 1 ? 0 : -60))) }) };
    });
  };
  const put = (uci: string) => {
    const x = new Chess(fen), m = x.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] ?? 'q' }), l: [number, number] = [...s.left];
    if (s.clock) { const i = turn === 'w' ? 0 : 1; l[i] = Math.max(0, l[i] - (s.moves.length ? Date.now() - t0.current : 0)) + s.clock[1] * 1000; }
    t0.current = Date.now();
    setNow(Date.now()), setLook(null), setHint(null), setWarn(null), setQuit(false);
    knockSan(m.san);
    set({ moves: [...s.moves, m.from + m.to + (m.promotion ?? '')], left: l });
    if (x.isGameOver()) finish(x.isCheckmate() ? (turn === 'w' ? '1-0' : '0-1') : '1/2-1/2', x.isCheckmate() ? 'matto' : x.isStalemate() ? 'stallo' : x.isInsufficientMaterial() ? 'materiale insufficiente' : 'ripetizione');
  };
  // ---- l'istruttore guarda la mossa prima che il socio risponda
  const move = async (uci: string) => {
    if (busy || warn) return;
    if (two || !s.coach) return put(uci);
    const my = ++run.current;
    setBusy(true);
    try {
      const x = new Chess(fen);
      x.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] ?? 'q' });
      if (x.isGameOver()) return put(uci);
      const a = await analyze({ id: 'x', pgn: `[FEN "${fen}"]\n1. ${sanOf(fen, uci)}` }, getLive(), { quality: 'fast' });
      if (my !== run.current) return;
      const p = a.plies[0];
      setWin(forSide(p.win, me)), setEv(evText(p.ev));
      if (p.loss > 14 && isSerious(p.cls)) {
        const n = note(a, 1, me);
        knock('bad');
        return setWarn({ uci, head: 'Aspetta un momento', text: n.text.filter((t) => !/^Meglio/.test(t)).slice(0, 2), shapes: n.shapes });
      }
      put(uci);
    } catch { put(uci); } finally { setBusy(false); }
  };
  useEffect(() => {
    if (over || two || turn === me || !bot) return;
    const my = ++run.current, t = Date.now();
    think(fen, s.elo, bot.style, getPool(), s.moves.length).then((u) => u && setTimeout(() => my === run.current && !seat.value?.over && put(u), Math.max(0, 550 + Math.random() * 500 - (Date.now() - t))));
    return () => { run.current++; };
  }, [fen, over]);
  useEffect(() => {
    if (!s.coach || two || turn !== me || over) return;
    let ok = true;
    getLive().go(fen, { nodes: 60000, multipv: 1 }).then((r) => ok && r.lines[0] && (setWin(forSide(winPct(r.lines[0].ev), me)), setEv(evText(r.lines[0].ev))), () => {});
    return () => { ok = false; };
  }, [fen]);
  const help = async () => {
    const r = await getLive().go(fen, { nodes: 200000, multipv: 1 }), u = r.lines[0]?.pv[0];
    if (!u) return;
    const f = sqIdx(u.slice(0, 2)), again = !!hint;
    setHint(again ? { shapes: [{ from: f, to: sqIdx(u.slice(2, 4)), kind: 'good' }], text: `${sayMove(fen, u, me)}.` } : { shapes: [{ sq: f, kind: 'good' }], text: 'Guarda questo pezzo. Dove starebbe meglio?' });
  };
  const back = () => { run.current++; setWarn(null); setHint(null); set({ moves: s.moves.slice(0, two || turn !== me ? -1 : -2) }); t0.current = Date.now(); };

  const h = c.history(), at = look ?? h.length, shown = look === null ? fen : fenOf(s, look), lastU = s.moves[at - 1] ?? null;
  const danger: Shape[] = s.coach && threats && !two && !over && turn === me && look === null && !hint ? hanging(parseBoard(fen), me, 1).slice(0, 3).map((x) => ({ from: x.by, to: x.sq, kind: 'bad' })) : [];
  const [result, ...how] = (over ?? '').split(' '), won = result !== '1/2-1/2' && (result === '1-0') === (me === 'w'), final = !over ? '' : result === '1/2-1/2' ? 'Patta' : two ? `Vince il ${result === '1-0' ? 'Bianco' : 'Nero'}` : won ? 'Hai vinto' : 'Hai perso';
  const pal = useMemo(() => stage('chat', '').by, []);
  const strip = (k: Color) => {
    const mineK = two || k === me;
    return <div class="player">{mineK ? <span class={'chip ' + k} /> : <Medal p={FACE[bot!.id]} tone={['misura', ...BOTS.map((x) => x.id)].indexOf(bot!.id)} />}<strong>{two ? (k === 'w' ? 'Bianco' : 'Nero') : k === me ? nick.value || 'Tu' : bot!.name}</strong><small>{!mineK && bot!.id !== 'motore' ? s.elo : ''}</small><Took fen={shown} c={k} />{s.clock && <time class={turn === k && ticking ? (left(k) < 20000 ? 'on low' : 'on') : ''}>{clockText(left(k))}</time>}</div>;
  };
  return (
    <div class="desk">
      <section class="stage">
        {strip(other(view))}
        <div class={'boardrow' + (s.coach && !two ? '' : ' bare')}>
          {s.coach && !two && <div class="evalbar" title="Chi sta meglio secondo il motore"><i style={{ height: (view === me ? win : 100 - win) + '%' }} class={view === me ? 'us' : 'them'} /><span class={(win >= 50) === (view === me) ? 'low' : 'high'}>{ev.replace(/^[+−]/, '')}</span></div>}
          <Board fen={warn ? applyFen(fen, warn.uci) : shown} view={view} last={warn ? warn.uci : lastU} shapes={warn ? warn.shapes : hint?.shapes ?? danger} canMove={over || look !== null || warn || busy ? null : two ? 'both' : me} onMove={over || look !== null || warn ? undefined : move} label="Partita" />
        </div>
        {strip(view)}
      </section>
      <section class="panel">
        <header class="bar"><button class="round" aria-label="Torna a Gioca" onClick={() => go('gioca')}><Icon n="prev" /></button><div class="title"><strong>{two ? 'Partita in due' : `Contro ${bot!.name}`}</strong><small>{s.clock ? `${s.clock[0] / 60} minuti${s.clock[1] ? ` + ${s.clock[1]}` : ''}` : 'Senza orologio'}</small></div>
          {s.coach && !two && <button class="round" aria-pressed={threats} aria-label="Mostra le minacce" title="Mostra le minacce" onClick={() => setThreats(!threats)}><Icon n="eye" /></button>}
          <button class="round" aria-label="Gira la scacchiera" onClick={() => setFlip(!flip)}><Icon n="flip" /></button></header>
        <div class="coachbox">
          <div class="face">{s.coach && !two && !over ? <><Avatar who={pal} /><small>{CAST[pal].name}</small></> : <Medal p={two ? 'N' : FACE[bot!.id]} tone={two ? 0 : ['misura', ...BOTS.map((x) => x.id)].indexOf(bot!.id)} big />}</div>
          <div class="bubble" aria-live="polite">
            {over ? <><h2><span>{final}</span></h2><p>{how.join(' ') ? `Per ${how.join(' ')}.` : ''} {!two && `«${result === '1/2-1/2' ? bot!.draw : won ? bot!.lose : bot!.win}»`}</p></>
              : warn ? <><h2><span>{warn.head}</span></h2><div class="words">{warn.text.map((t) => <p key={t}>{t}</p>)}</div></>
              : hint ? <p>{hint.text}</p>
              : <p>{two ? `Muove il ${turn === 'w' ? 'Bianco' : 'Nero'}.` : !s.moves.length && turn === me ? `«${bot!.hi}» Muovi tu.` : busy ? 'Guardo la mossa…' : turn !== me ? `${bot!.name} ci pensa…` : danger.length ? 'Attento: la freccia rossa mostra cosa può prenderti.' : s.coach ? 'Tocca a te. Prima guarda cosa ha attaccato lui.' : 'Tocca a te.'}{c.inCheck() && turn === me && ' Sei sotto scacco.'}</p>}
          </div>
          <div class="acts">
            {over ? <><button class="btn main" onClick={() => (h.length >= 4 ? go('partita/' + s.id) : say('Troppo corta per rivederla.', true))}>Rivedila con l’istruttore</button><button class="btn" onClick={() => sit({ bot: s.bot, me: two ? 'w' : other(me), start: s.start === START ? undefined : s.start, clock: s.clock, coach: s.coach })}>Rivincita</button></>
              : warn ? <><button class="btn main" onClick={() => (setWarn(null), (t0.current = Date.now()))}><Icon n="undo" />Ci ripenso</button><button class="btn" onClick={() => put(warn.uci)}>Gioco così</button></>
              : quit ? <><span>Vuoi abbandonare?</span><button class="btn danger" onClick={() => finish(two ? '*' : me === 'w' ? '0-1' : '1-0', 'abbandono')}>Sì, abbandono</button><button class="btn" onClick={() => setQuit(false)}>No</button></>
              : <>{!two && turn === me && s.coach && <button class="btn" onClick={help}><Icon n="bulb" />{hint ? 'Mostrami la mossa' : 'Un aiuto'}</button>}{(two || s.coach) && s.moves.length > (two ? 0 : 1) && <button class="btn" onClick={back}><Icon n="undo" />Riprendi</button>}<button class="btn end" onClick={() => (two ? go('gioca') : setQuit(true))}><Icon n="flag" />{two ? 'Esci' : 'Abbandona'}</button></>}
          </div>
        </div>
        <Sheet san={h} at={at} start={s.start} go={(n) => setLook(n >= h.length ? null : n)} />
        <footer class="nav"><button aria-label="Inizio" onClick={() => setLook(0)}><Icon n="first" /></button><button aria-label="Indietro" onClick={() => setLook(Math.max(0, at - 1))}><Icon n="prev" /></button><button aria-label="Avanti" onClick={() => setLook(at + 1 >= h.length ? null : at + 1)}><Icon n="next" /></button><button aria-label="Fine" onClick={() => setLook(null)}><Icon n="last" /></button>{look !== null && !over && <button class="btn main" onClick={() => setLook(null)}>Torna alla partita</button>}</footer>
      </section>
    </div>
  );
}
const applyFen = (fen: string, u: string) => { const c = new Chess(fen); c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] ?? 'q' }); return c.fen(); };
/** Le mosse in PGN, numerate dalla posizione di partenza. */
function body(c: Chess, start: string) {
  let n = +start.split(' ')[5] || 1, w = start.split(' ')[1] === 'w';
  return c.history().map((m, i) => { const t = w ? `${n}. ${m}` : i ? m : `${n}... ${m}`; if (!w) n++; w = !w; return t; }).join(' ');
}
/** Foglio delle mosse, senza voti: durante la partita non si danno giudizi. */
export function Sheet({ san, at, start = START, go }: { san: string[]; at: number; start?: string; go: (n: number) => void }) {
  const box = useRef<HTMLDivElement>(null), off = start.split(' ')[1] === 'b' ? 1 : 0, n0 = +start.split(' ')[5] || 1;
  useEffect(() => { const b = box.current, e = b?.querySelector<HTMLElement>('.on'); if (b && e) b.scrollTop = e.offsetTop - b.clientHeight / 2; }, [at, san.length]);
  const rows = Array.from({ length: Math.ceil((san.length + off) / 2) }, (_, r) => [r * 2 - off, r * 2 + 1 - off]);
  return <div class="moves" ref={box} aria-label="Mosse">{rows.map(([a, b], r) => <div class="mv" key={r}><span>{n0 + r}</span>{[a, b].map((i) => (san[i] ? <button key={i} class={i + 1 === at ? 'on' : ''} onClick={() => go(i + 1)}><b>{itSan(san[i])}</b></button> : <span key={i} />))}</div>)}</div>;
}

/** Orologio per una scacchiera vera: si tocca il proprio lato dopo aver mosso. */
export function Clock() {
  const [t, setT] = useState<[number, number]>([600, 0]), [left, setLeft] = useState<[number, number] | null>(null), [turn, setTurn] = useState<0 | 1 | null>(null), [pause, setPause] = useState(false), last = useRef(Date.now());
  useEffect(() => {
    if (turn === null || pause || !left) return;
    last.current = Date.now();
    const id = setInterval(() => { const d = Date.now() - last.current; last.current = Date.now(); setLeft((l) => { const x: [number, number] = [...l!]; x[turn] = Math.max(0, x[turn] - d); return x; }); }, 100);
    return () => clearInterval(id);
  }, [turn, pause, !!left]);
  const dead = left?.some((x) => x <= 0);
  const hit = (i: 0 | 1) => { if (!left || dead || pause || (turn !== null && turn !== i)) return; knock('move'); if (turn !== null) setLeft((l) => { const x: [number, number] = [...l!]; x[i] += t[1] * 1000; return x; }); setTurn(i ? 0 : 1); };
  if (!left) return (
    <div class="page narrow"><header class="head"><h1>Orologio</h1><p class="lead">Metti il telefono accanto alla scacchiera. Dopo la mossa tocca il tuo lato.</p></header>
      <div class="chips">{([[180, 0], [180, 2], [300, 0], [300, 3], [600, 0], [600, 5], [900, 10], [1800, 0]] as [number, number][]).map((x) => <button key={x.join()} class={t.join() === x.join() ? 'on' : ''} onClick={() => setT(x)}>{x[0] / 60}{x[1] ? ` + ${x[1]}` : ' min'}</button>)}</div>
      <div class="row"><button class="btn main" onClick={() => (setLeft([t[0] * 1000, t[0] * 1000]), setTurn(null), setPause(false))}>Prepara l’orologio</button><button class="btn" onClick={() => go('gioca')}>Indietro</button></div></div>);
  const Side = ({ i }: { i: 0 | 1 }) => <button class={'half' + (turn === i ? ' on' : '') + (left[i] <= 0 ? ' dead' : '')} onPointerDown={() => hit(i)}><b>{clockText(left[i])}</b><small>{left[i] <= 0 ? 'Tempo scaduto' : turn === null ? 'Tocca per far partire l’altro' : turn === i ? 'Tocca a te' : ''}</small></button>;
  return <div class="twin"><Side i={1} /><div class="row"><button class="btn" onClick={() => setPause(!pause)} disabled={turn === null || dead}>{pause ? 'Riprendi' : 'Pausa'}</button><button class="btn" onClick={() => setLeft(null)}>Azzera</button></div><Side i={0} /></div>;
}
