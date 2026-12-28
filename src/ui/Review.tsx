import { Chess } from 'chess.js';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { control, hanging, openedLines, other, parseBoard, sqIdx, val, type Color } from '../core/board';
import { getLive } from '../core/engine';
import { analyze, evAt, fenAt, forSide, isSerious, linesAt, moveNo, moverOf, sanOf, winAt, type Analysis, type Cls, type Game, type Tag } from '../core/game';
import { foeName, twins } from '../core/coach';
import { remark } from '../core/tutor';
import { planFor } from '../core/openings';
import { annotated, CLS, evText, HABIT, itSan, keyMoments, note, story, type Demo, type Shape } from '../core/words';
import { analyses, ensure, failed, games, go, items, job, ready, say, voice } from '../store';
import { inClaude } from '../platform';
import { ChatBar, Handoff, useChat } from './Chat';
import { knockSan, prepare, stage, unlock, utter } from './audio';
import { Board } from './Board';
import { rouse } from './Cast';
import { DemoSteps, useDemo } from './Demo';
import { day, Empty, Icon, Mark, Res, useKeys, versus } from './bits';

type Lens = 'off' | 'danger' | 'lines' | 'control';
const LENS: [Lens, string, string][] = [
  ['danger', 'In pericolo', 'I pezzi che si possono prendere guadagnandoci: cerchiati in rosso i tuoi, in verde i suoi.'],
  ['lines', 'Linee aperte', 'Le linee che si sono aperte con l’ultima mossa: quello che di solito sfugge.'],
  ['control', 'Controllo', 'Chi comanda ogni casa: verde se la controlli di più tu, rosso se la controlla di più lui.'],
];
type Branch = { at: number; a: Analysis }[]; // ogni mossa provata è una piccola analisi di una mossa sola

export function Review({ id }: { id: string }) {
  const [gid, plyStr] = id.split('/');
  const g = games.value.get(gid), a = analyses.value.get(gid), j = job.value?.id === gid ? job.value : null;
  useEffect(() => { if (ready.value) ensure(gid); }, [gid, ready.value]);
  if (!ready.value) return null;
  if (!g) return <Empty title="Questa partita non è qui"><p>Le partite restano nel browser in cui le hai aperte. Incolla di nuovo il PGN dalla pagina iniziale.</p><button class="btn main" onClick={() => go('')}>Vai all'inizio</button></Empty>;
  if (!a) return <Loading g={g} done={j?.done ?? 0} total={j?.total ?? 0} wins={j?.wins ?? []} />;
  return <Loaded key={gid} g={g} a={a} start={Number(plyStr) || 0} refining={!!j} />;
}

function Loading({ g, done, total, wins }: { g: Game; done: number; total: number; wins: (number | null)[] }) {
  return (
    <div class="loading">
      <h1>{versus(g)}</h1>
      {failed.value ? <><p>L'analisi non è partita: {failed.value}. Se il browser è vecchio, aggiornalo e riprova.</p><div class="row"><button class="btn main" onClick={() => ensure(g.id)}>Riprova</button></div></> : <p>{total ? `Posizione ${done} di ${total}` : 'Accendo il motore'}</p>}
      <div class="river ghost"><River wins={wins.map((w) => w ?? 50)} me={g.me ?? 'w'} at={0} marks={[]} /></div>
    </div>
  );
}

/** Il fiume: sopra la riva stai vincendo tu, sotto lui. */
function River({ wins, me, at, marks, onPick }: { wins: number[]; me: Color; at: number; marks: { ply: number; cls: Cls }[]; onPick?: (p: number) => void }) {
  const n = Math.max(1, wins.length - 1), y = (w: number) => 100 - forSide(w, me), pts = wins.map((w, i) => `${(i / n) * 1000},${y(w)}`);
  const pick = (e: PointerEvent) => {
    if (!onPick || (e.type === 'pointermove' && !e.buttons)) return;
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    onPick(Math.max(0, Math.min(n, Math.round(((e.clientX - r.left) / r.width) * n))));
  };
  return (
    <div class="river-in" onPointerDown={pick} onPointerMove={pick}>
      <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
        <defs><clipPath id="up"><rect x="0" y="0" width="1000" height="50" /></clipPath><clipPath id="dn"><rect x="0" y="50" width="1000" height="50" /></clipPath></defs>
        <polygon class="r-us" clip-path="url(#up)" points={`0,50 ${pts.join(' ')} 1000,50`} />
        <polygon class="r-them" clip-path="url(#dn)" points={`0,50 ${pts.join(' ')} 1000,50`} />
        <line class="r-mid" x1="0" x2="1000" y1="50" y2="50" />
      </svg>
      {marks.map((m) => <i key={m.ply} class={'c-' + m.cls} style={{ left: (m.ply / n) * 100 + '%', top: y(wins[m.ply]) + '%' }} />)}
      {onPick && <span class="r-now" style={{ left: (at / n) * 100 + '%' }} />}
    </div>
  );
}

function Loaded({ g, a, start, refining }: { g: Game; a: Analysis; start: number; refining: boolean }) {
  const [me, setMe] = useState<Color>(g.me ?? 'w');
  const [ply, setPly] = useState(Math.min(start, a.plies.length));
  const [lens, setLens] = useState<Lens>('off');
  const [flip, setFlip] = useState(false);
  const [demo, setDemo] = useState<Demo | null>(null);
  const [branch, setBranch] = useState<Branch>([]);
  const [busy, setBusy] = useState(false);
  const film = useRef<AbortController | null>(null), [filming, setFilming] = useState(false), [caption, setCaption] = useState('');
  const n = a.plies.length, view = flip ? other(me) : me;
  const keys = useMemo(() => keyMoments(a, me), [a, me]);
  const tale = useMemo(() => story(a, g, me), [a, g, me]);
  const cur = branch.length ? branch[branch.length - 1].a : null;
  const nt = useMemo(() => (cur ? note(cur, 1, me) : note(a, ply, me)), [a, ply, me, cur]);
  const dm = useDemo(demo, me);

  const moved = useRef(false);
  const cut = () => (film.current?.abort(), setFilming(false), setCaption(''));
  const jump = (p: number, sound = true) => {
    const q = Math.max(0, Math.min(n, p));
    setDemo(null);
    setBranch([]);
    if (sound && q === ply + 1) knockSan(a.plies[q - 1].san);
    setPly(q);
  };
  const user = (p: number) => ((moved.current = true), cut(), jump(p));
  const step = (d: number) => {
    if (demo) return dm.jump(Math.max(0, Math.min(dm.steps.length, dm.at + d)));
    if (branch.length && d < 0) return setBranch(branch.slice(0, -1));
    user(ply + d);
  };
  const nextKey = () => user(keys.find((k) => k > ply) ?? n);
  useEffect(() => { if (start !== ply) user(start); }, [start]);
  useEffect(() => () => film.current?.abort(), []);
  useEffect(() => { if (!inClaude) history.replaceState(null, '', `#/partita/${g.id}${ply ? '/' + ply : ''}`); }, [ply]);

  const fen = demo ? dm.fen : cur ? cur.plies[0].fen : fenAt(a, ply);
  const last = demo ? dm.uci : cur ? cur.plies[0].uci : ply ? a.plies[ply - 1].uci : null;
  const ev = cur ? cur.plies[0].ev : evAt(a, ply), win = forSide(cur ? cur.plies[0].win : winAt(a, ply), me);

  const tryMove = async (uci: string) => {
    if (busy) return;
    cut();
    const nxt = !branch.length && !demo ? a.plies[ply] : null;
    if (nxt?.uci === uci) return jump(ply + 1);
    const from = fen, san = sanOf(from, uci);
    knockSan(san);
    setDemo(null);
    setBusy(true);
    try {
      const x = await analyze({ id: 'prova', pgn: `[FEN "${from}"]\n1. ${san}` }, getLive(), { quality: 'fast' });
      setBranch((b) => [...b, { at: ply, a: x }]);
    } finally { setBusy(false); }
  };
  const reply = () => {
    const l = cur?.plies[0].lines[0];
    if (l) tryMove(l.pv[0]);
  };

  const [drawn, setDrawn] = useState<Shape[]>([]);
  useEffect(() => setDrawn([]), [ply, branch, demo]);
  const chat = useChat(() => ({ fen, me, a: cur ? null : a, ply, g, quiz: null }), { show: setDrawn, line: (start, ucis) => (cut(), setDemo({ label: '', start, ucis, tone: 'good' })) });
  useEffect(rouse, [voice.value]);
  // compagnia mentre scorri da solo: parla solo se c'è qualcosa da dire, e tace appena ti muovi
  useEffect(() => {
    if (!moved.current || filming || demo || branch.length || voice.value === 'off') return;
    const c = new AbortController(), t = setTimeout(() => { const r = remark(a, ply, me); if (r) utter(stage(/^(Qui finisce|E qui)/.test(r) ? 'chat' : ['brilliant', 'great'].includes(a.plies[ply - 1].cls) || r.startsWith('Matto') ? 'praise' : 'why', r), c.signal); }, 550);
    return () => (clearTimeout(t), c.abort());
  }, [ply, filming, demo, branch, voice.value]);

  const runFilm = async () => {
    if (filming) return cut();
    unlock();
    const c = (film.current = new AbortController()), s = c.signal;
    const wait = (ms: number) => new Promise<void>((ok) => { const t = setTimeout(ok, ms); s.addEventListener('abort', () => (clearTimeout(t), ok()), { once: true }); });
    setFilming(true);
    const from = ply >= n ? 0 : ply;
    if (!from) {
      jump(0, false);
      const intro = tale.lines[0] ?? 'Ecco la partita.';
      setCaption(intro);
      await utter(stage('open', intro), s);
    }
    const memo = new Map<number, ReturnType<typeof stage>>(), told = (p: number) => {
      const x = note(a, p, me);
      if (!memo.has(p)) memo.set(p, stage(['brilliant', 'great'].includes(a.plies[p - 1].cls) ? 'praise' : 'why', [x.title + '.', ...x.text.slice(0, 2)].join(' ')));
      return memo.get(p)!;
    };
    const next = keys.find((k) => k > from);
    if (next) prepare([told(next)]);
    for (let p = from + 1; p <= n && !s.aborted; p++) {
      knockSan(a.plies[p - 1].san);
      jump(p, false);
      if (keys.includes(p)) {
        const l = told(p), after = keys.find((k) => k > p);
        setCaption(l.text);
        if (after) prepare([l, told(after)]);
        await utter(l, s);
        await wait(300);
      } else {
        setCaption('');
        await wait(keys.includes(p + 1) ? 800 : 420);
      }
    }
    if (!s.aborted) {
      const end = tale.lesson ? `Da ricordare: ${HABIT[tale.lesson.tag].ask}` : 'Partita pulita, complimenti.';
      setCaption(end);
      await utter(stage('home', end), s);
      setFilming(false);
    }
  };

  useKeys({ ArrowLeft: () => step(-1), ArrowRight: () => step(1), ArrowDown: nextKey, ArrowUp: () => user([...keys].reverse().find((k) => k < ply) ?? 0), Home: () => user(0), End: () => user(n), f: () => setFlip(!flip), ' ': runFilm,
    l: () => setLens(lens === 'off' ? 'danger' : lens === 'danger' ? 'lines' : lens === 'lines' ? 'control' : 'off') }, [ply, demo, dm.at, branch, flip, lens, filming]);

  // ---- cosa disegnare
  const B = parseBoard(fen);
  let shapes: Shape[] = demo || lens !== 'off' ? [] : nt.shapes;
  if (cur && !demo && lens === 'off' && cur.plies[0].lines[0] && !shapes.length) {
    const u = cur.plies[0].lines[0].pv[0];
    shapes = [{ from: sqIdx(u.slice(0, 2)), to: sqIdx(u.slice(2, 4)), kind: 'info' }];
  }
  if (drawn.length && !demo && lens === 'off') shapes = drawn;
  const marks: Record<number, string> = {};
  let lensText = LENS.find((l) => l[0] === lens)?.[2] ?? '';
  if (lens === 'danger') {
    const us = hanging(B, me, 1), them = hanging(B, other(me), 1);
    us.forEach((h) => (marks[h.sq] = 'risk'));
    them.forEach((h) => (marks[h.sq] = 'prey'));
    shapes = [...us.map((h) => ({ from: h.by, to: h.sq, kind: 'bad' as const })), ...them.map((h) => ({ from: h.by, to: h.sq, kind: 'good' as const }))];
    if (!us.length && !them.length) lensText = 'Nessun pezzo in pericolo in questa posizione.';
  }
  if (lens === 'lines') {
    const prev = cur ? cur.start : fenAt(a, ply - 1);
    const op = last && !demo ? openedLines(parseBoard(prev), B, sqIdx(last.slice(0, 2))) : [];
    shapes = op.map((o) => ({ from: o.slider, to: o.target, kind: (B[o.slider] === B[o.slider].toUpperCase()) === (me === 'w') ? ('good' as const) : ('bad' as const) }));
    if (!op.length) lensText = 'L’ultima mossa non ha aperto linee verso pezzi avversari.';
  }
  const shownCls = demo ? null : nt.cls;
  const badge = shownCls && last && !['good', 'forced'].includes(shownCls) ? { sq: sqIdx(last.slice(2, 4)), mark: CLS[shownCls].mark, cls: shownCls } : null;
  const river = [{ ply: 0, cls: 'good' as Cls }, ...a.plies.map((p, i) => ({ ply: i + 1, cls: p.cls }))].filter((m) => m.ply && (keys.includes(m.ply) || (isSerious(m.cls) && moverOf(a, m.ply - 1) === me)));
  const lesson = nt.ask && ply ? a.plies[ply - 1].tags.find((t) => t !== 'far') : undefined;

  const clock = (c: Color) => {
    for (let i = ply - 1; i >= 0; i--) if (moverOf(a, i) === c && a.plies[i].clock !== undefined) {
      const s = Math.floor(a.plies[i].clock!);
      return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    }
    return '';
  };
  const Side = ({ c }: { c: Color }) => (
    <div class="side">
      <strong>{c === 'w' ? g.white : g.black}</strong> <span>{(c === 'w' ? g.wr : g.br) ?? ''}</span>
      <em>{Math.round(a.acc[c])}% precisione</em>{clock(c) && <time>{clock(c)}</time>}
    </div>
  );

  return (
    <div class="review">
      <section class="stage">
        <Side c={other(view)} />
        <div class="boardrow">
          <div class="evalbar" role="img" aria-label={`Valutazione ${evText(ev)}`}><i style={{ height: (view === me ? win : 100 - win) + '%' }} class={view === me ? 'us' : 'them'} /><span>{evText(ev)}</span></div>
          <Board fen={fen} view={view} last={last} shapes={shapes} marks={marks} heat={lens === 'control' ? control(B) : null} badge={badge} canMove={demo ? null : 'both'} onMove={demo ? undefined : tryMove}
            label={demo ? undefined : nt.title} />
        </div>
        <Side c={view} />
        <div class="river"><River wins={[a.first.win, ...a.plies.map((p) => p.win)]} me={me} at={ply} marks={river} onPick={user} /></div>
        <div class="controls">
          <button aria-label="Inizio" onClick={() => user(0)}><Icon n="first" /></button>
          <button aria-label="Indietro" onClick={() => step(-1)}><Icon n="prev" /></button>
          <button aria-label="Avanti" onClick={() => step(1)}><Icon n="next" /></button>
          <button class="wide" onClick={nextKey}><span class="long">Prossimo momento chiave</span><span class="short">Momento chiave</span></button>
          <button class={'film' + (filming ? ' on' : '')} onClick={runFilm} title="Ti racconta la partita, fermandosi dove conta"><Icon n={filming ? 'stop' : 'play'} />{filming ? 'Ferma' : 'Film'}</button>
          <button aria-label="Gira la scacchiera" onClick={() => setFlip(!flip)}><Icon n="flip" /></button>
        </div>
        {filming && caption && <p class="caption" aria-live="polite">{caption}</p>}
        <div class="lens">
          <span><Icon n="eye" />Lente</span>
          {LENS.map(([k, name]) => <button key={k} class={lens === k ? 'on' : ''} aria-pressed={lens === k} onClick={() => setLens(lens === k ? 'off' : k)}>{name}</button>)}
          {lens !== 'off' && <p>{lensText}</p>}
        </div>
      </section>

      <section class="talk">
        {demo ? (
          <DemoSteps demo={dm} title={demo.tone === 'bad' ? 'Cosa succede' : 'La strada giusta'} tone={demo.tone} onClose={() => setDemo(null)} />
        ) : branch.length || busy ? (
          <div class="note try">
            <h2>{busy ? 'Ci penso…' : 'E se avessi giocato così?'}</h2>
            {cur && !busy && (
              <>
                <p class="said"><Mark c={cur.plies[0].cls} />{nt.title}</p>
                {nt.text.map((t) => <p key={t}>{t}</p>)}
                <p class="soft">Mosse provate: {branch.map((b) => itSan(b.a.plies[0].san)).join(', ')}. Muovi ancora i pezzi, di tutti e due i colori.</p>
              </>
            )}
            <div class="row">
              {cur?.plies[0].lines[0] && <button class="btn" disabled={busy} onClick={reply}>Fai rispondere il motore</button>}
              <button class="btn" onClick={() => setBranch(branch.slice(0, -1))}>Togli l'ultima</button>
              <button class="btn main" onClick={() => setBranch([])}>Torna alla partita</button>
            </div>
          </div>
        ) : ply === 0 ? (
          <Summary g={g} a={a} me={me} setMe={setMe} tale={tale} keys={keys} jump={user} film={runFilm} refining={refining} />
        ) : (
          <div class="note">
            <p class="said">{nt.cls && <Mark c={nt.cls} />}<strong>{moveNo(a, ply - 1)}{moverOf(a, ply - 1) === 'w' ? '.' : '…'} {itSan(a.plies[ply - 1].san)}</strong> {nt.cls && CLS[nt.cls].name}</p>
            <h2>{nt.title}</h2>
            {nt.text.map((t) => <p key={t}>{t}</p>)}
            {nt.demos.length > 0 && <div class="row">{nt.demos.map((d) => <button key={d.label} class={'btn tone-' + d.tone} onClick={() => (cut(), setDemo(d))}><Icon n="play" />{d.label}</button>)}</div>}
            {nt.ask && <p class="ask">La domanda che l'avrebbe evitato: <strong>{nt.ask}</strong></p>}
            {lesson && <Twins tag={lesson} game={g.id} ply={ply} />}
            {ply < n && (
              <details class="lines"><summary>Le mosse migliori adesso</summary>
                <ul>{linesAt(a, ply).map((l) => <li key={l.pv[0]}><button onClick={() => (cut(), setDemo({ label: '', start: fenAt(a, ply), ucis: l.pv.slice(0, 6), tone: 'good' }))}><b>{itSan(sanOf(fenAt(a, ply), l.pv[0]))}</b> {evText(l.ev)}</button></li>)}</ul>
              </details>
            )}
          </div>
        )}
        <div class="askbox">{chat.log.slice(-4).map((b, i, xs) => <p key={i} class={b.who + (i === xs.length - 1 ? ' last' : '')}>{b.text}{b.more && <Handoff b={b} />}</p>)}<ChatBar chat={chat} /></div>
        <Moves a={a} ply={ply} jump={user} />
        <div class="row foot">
          {ply < n && new Chess(fenAt(a, ply)).moves().length > 0 && <button class="btn" onClick={() => go(`gioca/${g.id}/${ply}/${me}`)}><Icon n="sword" />Rigioca da qui</button>}
          {g.url && <a class="btn" href={g.url} target="_blank" rel="noreferrer">Apri su chess.com</a>}
          <button class="btn" onClick={() => navigator.clipboard.writeText(annotated(a, g, me)).then(() => say('PGN commentato copiato'), () => say('Il browser non permette di copiare', true))}>Copia PGN commentato</button>
          <button class="btn" aria-pressed={voice.value === 'on'} onClick={() => (voice.value = voice.value === 'on' ? 'off' : 'on')}><Icon n={voice.value === 'on' ? 'sound' : 'mute'} />Commenti a voce {voice.value === 'on' ? 'accesi' : 'spenti'}</button>
        </div>
      </section>
    </div>
  );
}

function Twins({ tag, game, ply }: { tag: Tag; game: string; ply: number }) {
  const xs = twins(items.value, tag, { game, ply }).filter((r) => r.game !== game);
  if (!xs.length) return null;
  return (
    <details class="twins">
      <summary>Ti è già successo {xs.length === 1 ? 'un’altra volta' : `altre ${xs.length} volte`}</summary>
      <div class="minis">
        {xs.slice(0, 4).map((r) => {
          const g = games.value.get(r.game)!, a = analyses.value.get(r.game)!;
          return (
            <button key={r.game + r.ply} onClick={() => go(`partita/${r.game}/${r.ply}`)}>
              <Board small fen={fenAt(a, r.ply)} view={g.me!} last={a.plies[r.ply - 1].uci} shapes={note(a, r.ply, g.me!).shapes} />
              <span>{foeName(g)}, {day(g.end)}</span>
            </button>
          );
        })}
      </div>
    </details>
  );
}

function Summary({ g, a, me, setMe, tale, keys, jump, film, refining }: { g: Game; a: Analysis; me: Color; setMe: (c: Color) => void; tale: ReturnType<typeof story>; keys: number[]; jump: (p: number) => void; film: () => void; refining: boolean }) {
  const count = (c: Color, k: Cls) => a.plies.filter((p, i) => p.cls === k && moverOf(a, i) === c).length;
  const shown = (['brilliant', 'great', 'best', 'inaccuracy', 'mistake', 'miss', 'blunder'] as Cls[]).filter((k) => count('w', k) + count('b', k));
  const plan = a.opening && planFor(a.opening.family, me);
  return (
    <div class="note summary">
      <p class="said"><Res g={g} /> {[day(g.end), g.how && !/ha vinto|won|^\*$/.test(g.how) ? g.how : ''].filter(Boolean).join(', ')}{refining && <span class="soft"> Sto affinando…</span>}</p>
      <h2>{g.me ? `Contro ${foeName(g)}` : `${g.white} – ${g.black}`}</h2>
      {!g.me && <p class="row">Da che parte stavi? {(['w', 'b'] as Color[]).map((c) => <button key={c} class={'btn' + (me === c ? ' main' : '')} onClick={() => setMe(c)}>{c === 'w' ? 'Bianco' : 'Nero'}</button>)}</p>}
      {tale.lines.map((l) => <p key={l}>{l}</p>)}
      {tale.lesson && (
        <button class="lesson" onClick={() => jump(tale.lesson!.ply)}>
          <span>La lezione di questa partita</span><strong>{HABIT[tale.lesson.tag].ask}</strong><em>{HABIT[tale.lesson.tag].name}: rivedi la mossa {moveNo(a, tale.lesson.ply - 1)}</em>
        </button>
      )}
      <div class="row"><button class="btn main" onClick={() => go('lezione/' + g.id)}><Icon n="talk" />Rivedila con l'istruttore</button><button class="btn" onClick={film}><Icon n="play" />Racconta la partita</button>{keys[0] && <button class="btn" onClick={() => jump(keys[0])}>Vai al primo momento chiave</button>}</div>
      <table class="tally"><thead><tr><th>{g.white}</th><th /><th>{g.black}</th></tr></thead>
        <tbody>
          <tr class="acc"><td>{Math.round(a.acc.w)}%</td><th>Precisione</th><td>{Math.round(a.acc.b)}%</td></tr>
          {shown.map((k) => <tr key={k}><td>{count('w', k)}</td><th><Mark c={k} />{CLS[k].plural}</th><td>{count('b', k)}</td></tr>)}
        </tbody></table>
      {a.opening && <div class="theory"><h3>{a.opening.family}</h3>{plan ? <p>{plan}</p> : <p>Porta fuori cavalli e alfieri, poi arrocca. La donna può aspettare.</p>}{a.book > 0 && a.book < a.plies.length && <button class="link" onClick={() => jump(a.book + 1)}>Vai alla prima mossa fuori teoria</button>}</div>}
    </div>
  );
}

function Moves({ a, ply, jump }: { a: Analysis; ply: number; jump: (p: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const e = box.current?.querySelector<HTMLElement>('.on');
    if (e && box.current) box.current.scrollTop = e.offsetTop - box.current.clientHeight / 2;
  }, [ply]);
  const rows: number[][] = [];
  a.plies.forEach((_, i) => (moverOf(a, i) === 'w' || !rows.length ? rows.push([i]) : rows[rows.length - 1].push(i)));
  return (
    <div class="moves" ref={box}>
      {rows.map((r) => (
        <div key={r[0]}><span>{moveNo(a, r[0])}</span>
          {r.map((i) => {
            const p = a.plies[i];
            return <button key={i} class={i + 1 === ply ? 'on' : ''} onClick={() => jump(i + 1)}>{itSan(p.san)}{!['best', 'good', 'book', 'forced'].includes(p.cls) && <Mark c={p.cls} />}</button>;
          })}
        </div>
      ))}
    </div>
  );
}
export { val };
