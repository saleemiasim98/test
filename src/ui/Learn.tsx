// Impara: lezioni in cui si muovono i pezzi, aperture, occhio e notazione, posizioni da giocare, partite celebri.
import { Chess } from 'chess.js';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { sqIdx, sqName, type Color } from '../core/board';
import { BASICS, unfinished } from '../core/coach';
import { getLive } from '../core/engine';
import { analyze, sanOf } from '../core/game';
import { LESSONS, type Lesson } from '../data/lessons';
import { CLASSICS, type Classic } from '../data/masters';
import { DRILLS, STUDIES, type Study } from '../data/study';
import { planFor } from '../core/openings';
import { puzzles } from '../core/puzzles';
import { boardFen, makeSolo, soloMove, soloOk } from '../core/solo';
import { itSan, lower, sayMove, type Shape } from '../core/words';
import { club, go, items, mark, say } from '../store';
import { knock, knockSan, stage } from './audio';
import { CAST } from '../core/cast';
import { Avatar } from './Cast';
import { Board } from './Board';
import { day, Empty, Icon, Ring } from './bits';
import { PlayOut } from './Play';
import { playOn } from './Puzzles';
import { Sheet, sit } from './Table';

export function Learn({ sub, arg }: { sub?: string; arg?: string }) {
  const l = LESSONS.find((x) => x.id === arg), s = STUDIES.find((x) => x.id === arg), c = CLASSICS.find((x) => x.id === arg), d = DRILLS.find((x) => x.id === arg);
  if (sub === 'lezione' && l) return <Lezione key={arg} l={l} />;
  if (sub === 'apertura' && s) return <Opening key={arg} s={s} />;
  if (sub === 'maestri' && c) return <Master key={arg} c={c} />;
  if (sub === 'posizione' && d) return <PlayOut key={arg} fen={d.fen} me={d.me} level="perfetto" title={d.name} intro={d.tip} goal={d.goal} onEnd={(won, drew) => (won || (drew && d.goal === 'draw')) && mark((k) => ({ drills: { ...k.drills, [d.id]: (k.drills[d.id] ?? 0) + 1 } }))} exits={<Exit />} />;
  if (sub === 'occhio') return <Vision />;
  if (sub === 'solitario') return <Solo />;
  return <Hub />;
}
const Exit = () => <button class="btn" onClick={() => go('impara')}>Esci</button>;
const PARTS = ['Le prime armi', 'I colpi', 'Chiudere la partita', 'Il piano'] as const;

function Hub() {
  const k = club.value, next = LESSONS.find((l) => !k.lessons[l.id]) ?? LESSONS[0], done = LESSONS.filter((l) => k.lessons[l.id]).length, uf = unfinished(items.value).slice(0, 4);
  return (
    <div class="page">
      <header class="head"><h1>Impara</h1><p class="lead">Niente video da guardare: qui muovi tu, dalla prima mossa.</p></header>
      <section class="card feature wide-feature">
        <button class="thumb" aria-label={'Apri la lezione: ' + next.name} onClick={() => go('impara/lezione/' + next.id)}><Board small fen={next.steps[0].fen} view={next.steps[0].fen.split(' ')[1] as Color} /></button>
        <div><small>{done ? (done === LESSONS.length ? 'Percorso finito, da ripassare' : `Lezione ${LESSONS.indexOf(next) + 1} di ${LESSONS.length}`) : 'Si comincia da qui'}</small><h2>{next.name}</h2><p>{next.idea}</p><button class="btn main" onClick={() => go('impara/lezione/' + next.id)}>{done ? 'Continua' : 'Comincia'}</button></div>
        <Ring v={done / LESSONS.length}>{done}/{LESSONS.length}</Ring>
      </section>
      <section class="block"><h2>Il percorso</h2>
        <div class="path">{PARTS.map((p) => <div key={p}><h3>{p}</h3><ol>{LESSONS.filter((l) => l.part === p).map((l) => <li key={l.id}><button class={k.lessons[l.id] ? 'done' : l === next ? 'next' : ''} onClick={() => go('impara/lezione/' + l.id)}><i>{k.lessons[l.id] ? <Icon n="ok" /> : null}</i><span>{l.name}</span></button></li>)}</ol></div>)}</div>
      </section>
      <section class="block"><h2>Aperture</h2><p class="soft">Prima le vedi, poi le ripeti senza aiuto. Bastano due col Bianco e due col Nero.</p>
        <div class="grid4">{STUDIES.map((s) => { const c = new Chess(); s.line.split(' ').slice(0, 7).forEach((m) => c.move(m)); return <button key={s.id} class="mini" onClick={() => go('impara/apertura/' + s.id)}><Board small fen={c.fen()} view={s.me} /><b>{s.name}</b><small>Col {s.me === 'w' ? 'Bianco' : 'Nero'}{k.openings[s.id] ? ', imparata' : ''}</small></button>; })}</div>
      </section>
      <section class="block"><h2>Occhio e notazione</h2>
        <div class="pair two-up">
          <article class="card side"><Ring v={(k.vision.case ?? 0) / 25}>{k.vision.case ?? '–'}</Ring><div><h3>Trova la casa, trova la mossa</h3><p>Trenta secondi per leggere «Cf3» e vederla subito sulla scacchiera.</p><button class="btn" onClick={() => go('impara/occhio')}>Comincia</button></div></article>
          <article class="card side"><Ring v={(k.vision.solo ?? 0) / 20}>{k.vision.solo ?? '–'}</Ring><div><h3>Solitario</h3><p>Ogni mossa è una presa e deve restare un pezzo solo. Allena a vedere due mosse avanti.</p><button class="btn" onClick={() => go('impara/solitario')}>Comincia</button></div></article>
        </div>
      </section>
      <section class="block"><h2>Posizioni da giocare</h2><p class="soft">Contro il motore, finché non ti riesce.</p>
        <div class="path">
          <div><h3>Matti di base</h3><ol>{BASICS.map((b) => <li key={b.id}><button onClick={() => go('allenamento/chiudi/' + b.id)}><i /><span>{b.name}</span></button></li>)}</ol></div>
          {(['Finali', 'Attaccare', 'Vantaggio', 'Difendersi'] as const).map((g) => <div key={g}><h3>{g === 'Vantaggio' ? 'Vincere quando sei avanti' : g}</h3><ol>{DRILLS.filter((x) => x.group === g).map((x) => <li key={x.id}><button class={k.drills[x.id] ? 'done' : ''} onClick={() => go('impara/posizione/' + x.id)}><i>{k.drills[x.id] ? <Icon n="ok" /> : null}</i><span>{x.name}</span></button></li>)}</ol></div>)}
        </div>
        {uf.length > 0 && <><h3>Partite tue da chiudere</h3><p class="soft">Le avevi in pugno e sono scappate.</p><div class="grid4">{uf.map((u) => <button key={u.ref.game} class="mini" onClick={() => go('allenamento/chiudi/' + u.ref.game)}><Board small fen={u.fen} view={u.me} /><b>Contro {u.foe}</b><small>{day(u.at)}</small></button>)}</div></>}
      </section>
      <section class="block"><h2>Alla scuola dei maestri</h2><p class="soft">Prendi il posto di chi ha vinto e indovina le sue mosse.</p>
        <ul class="shelf">{CLASSICS.map((c) => <li key={c.id}><button onClick={() => go('impara/maestri/' + c.id)}><b>{c.name}</b><span>{c.white} – {c.black}, {c.year}</span><small>{k.masters[c.id] !== undefined ? `${k.masters[c.id]}% indovinate` : ''}</small></button></li>)}</ul>
      </section>
    </div>
  );
}

/** Il volto dell'istruttore accanto a una consegna. */
const Voice = ({ title, children }: { title: string; children: preact.ComponentChildren }) => {
  const by = useMemo(() => stage('chat', '').by, []);
  return <div class="coachbox"><div class="face"><Avatar who={by} /><small>{CAST[by].name}</small></div><div class="bubble" aria-live="polite"><h2><span>{title}</span></h2><div class="words">{children}</div></div></div>;
};
const Head = ({ title, sub, back = 'impara', children }: { title: string; sub: string; back?: string; children?: preact.ComponentChildren }) => <header class="bar"><button class="round" aria-label="Indietro" onClick={() => go(back)}><Icon n="prev" /></button><div class="title"><strong>{title}</strong><small>{sub}</small></div>{children}</header>;

function Lezione({ l }: { l: Lesson }) {
  const [i, setI] = useState(0), s = l.steps[i], [st, setSt] = useState<{ fen: string; last: string | null; s: 'go' | 'ok' | 'bad' }>({ fen: s?.fen ?? '', last: null, s: 'go' }), [help, setHelp] = useState(0), me = (s?.fen ?? ' w').split(' ')[1] as Color;
  const load = (n: number) => { setI(n); setHelp(0); if (l.steps[n]) setSt({ fen: l.steps[n].fen, last: null, s: 'go' }); else mark((c) => ({ lessons: { ...c.lessons, [l.id]: (c.lessons[l.id] ?? 0) + 1 } })); };
  const move = (u: string) => {
    const r = playOn(s.fen, u), ok = s.ok.includes(u) || (r.mate && s.ok.some((x) => playOn(s.fen, x).mate));
    knockSan(r.san);
    knock(ok ? 'good' : 'bad');
    setSt({ fen: r.fen, last: u, s: ok ? 'ok' : 'bad' });
  };
  const nx = LESSONS[LESSONS.indexOf(l) + 1];
  if (!s) return (
    <Empty title="Lezione finita"><p>{l.idea}</p><div class="row">{l.theme && <button class="btn main" onClick={() => go('problemi/tema/' + l.theme)}>Allena questo tema</button>}{nx && <button class={'btn' + (l.theme ? '' : ' main')} onClick={() => go('impara/lezione/' + nx.id)}>Prossima: {nx.name}</button>}<Exit /></div></Empty>
  );
  const f = s.ok[0], shapes: Shape[] = st.s !== 'go' ? [] : help > 1 ? [{ from: sqIdx(f.slice(0, 2)), to: sqIdx(f.slice(2, 4)), kind: 'good' }] : help ? [{ sq: sqIdx(f.slice(0, 2)), kind: 'good' }] : [];
  return (
    <div class="desk">
      <section class="stage solo-stage"><Board fen={st.fen} view={me} last={st.last} shapes={shapes} canMove={st.s === 'go' ? me : null} onMove={st.s === 'go' ? move : undefined} badge={st.last && st.s !== 'go' ? { sq: sqIdx(st.last.slice(2, 4)), mark: st.s === 'ok' ? '✓' : '×', cls: st.s === 'ok' ? 'best' : 'blunder' } : null} label={l.name} /></section>
      <section class="panel"><Head title={l.name} sub={l.part} />
        <div class="steps" aria-label={`Passo ${i + 1} di ${l.steps.length}`}>{l.steps.map((_, n) => <i key={n} class={n < i ? 'past' : n === i ? 'on' : ''} />)}</div>
        <Voice title={st.s === 'ok' ? 'Esatto' : st.s === 'bad' ? 'Non questa' : s.ask}><p>{st.s === 'ok' ? s.yes : st.s === 'bad' ? s.no ?? 'Riprova.' : s.say}</p></Voice>
        <div class="acts pad">{st.s === 'ok' ? <button class="btn main" onClick={() => load(i + 1)}>{i + 1 < l.steps.length ? 'Avanti' : 'Finisci la lezione'}</button> : st.s === 'bad' ? <button class="btn main" onClick={() => setSt({ fen: s.fen, last: null, s: 'go' })}><Icon n="retry" />Riprova</button> : <button class="btn" onClick={() => setHelp(help + 1)} disabled={help > 1}><Icon n="bulb" />{help ? 'Mostrami la mossa' : 'Un indizio'}</button>}</div>
        <div class="fill">{i === 0 && st.s === 'go' && <p class="idea">{l.idea}</p>}</div>
      </section>
    </div>
  );
}

/** Prima guidata con le frecce, poi a memoria. */
function Opening({ s }: { s: Study }) {
  const plan = useMemo(() => { const c = new Chess(); return s.line.split(' ').map((m) => { const before = c.fen(), x = c.move(m); return { before, fen: c.fen(), uci: x.from + x.to + (x.promotion ?? ''), san: x.san, by: x.color as Color }; }); }, [s]);
  const [round, setRound] = useState<0 | 1>(0), [at, setAt] = useState(0), [miss, setMiss] = useState<{ fen: string; uci: string; san: string } | null>(null), [slips, setSlips] = useState(0), end = at >= plan.length, step = plan[at], mineTurn = !end && step.by === s.me;
  useEffect(() => { if (end || mineTurn) return; const t = setTimeout(() => (knockSan(step.san), setAt(at + 1)), 600); return () => clearTimeout(t); }, [at, end, mineTurn, round]);
  useEffect(() => { if (end && round === 1) mark((c) => ({ openings: { ...c.openings, [s.id]: (c.openings[s.id] ?? 0) + 1 } })); }, [end]);
  const move = (u: string) => { const r = playOn(step.before, u); knockSan(r.san); if (u === step.uci) setAt(at + 1); else (knock('bad'), setSlips(slips + 1), setMiss({ fen: r.fen, uci: u, san: r.san })); };
  const start = (r: 0 | 1) => { setRound(r); setAt(0); setMiss(null); setSlips(0); };
  const fen = miss ? miss.fen : at ? plan[at - 1].fen : plan[0].before, prev = plan[at - 1], tell = prev ? sayMove(prev.before, prev.uci, s.me) : '';
  const arrow: Shape[] = mineTurn && !miss && round === 0 ? [{ from: sqIdx(step.uci.slice(0, 2)), to: sqIdx(step.uci.slice(2, 4)), kind: 'good' }] : [], plan2 = planFor(s.name, s.me);
  return (
    <div class="desk">
      <section class="stage solo-stage"><Board fen={fen} view={s.me} last={miss?.uci ?? prev?.uci ?? null} shapes={arrow} canMove={mineTurn && !miss ? s.me : null} onMove={mineTurn && !miss ? move : undefined} label={s.name} /></section>
      <section class="panel"><Head title={s.name} sub={`Col ${s.me === 'w' ? 'Bianco' : 'Nero'}`} />
        <div class="tabs" role="tablist"><button role="tab" aria-selected={round === 0} onClick={() => start(0)}>Guidata</button><button role="tab" aria-selected={round === 1} onClick={() => start(1)}>A memoria</button></div>
        <Voice title={end ? (round ? (slips ? `Ci sei quasi: ${slips} ${slips === 1 ? 'incertezza' : 'incertezze'}` : 'Imparata') : 'Fino qui tutto bene') : miss ? `Qui non ${itSan(miss.san)}` : mineTurn ? (round ? 'Tocca a te' : 'Segui la freccia') : 'Muove lui'}>
          <p>{end ? s.then : miss ? `La mossa della linea è ${itSan(step.san)}.` : at ? `${tell}.` : s.idea}</p>{end && plan2 && <p class="soft">{plan2}</p>}</Voice>
        <div class="acts pad">{end ? <><button class="btn main" onClick={() => start(1)}>{round ? 'Ancora una volta' : 'Ora a memoria'}</button><button class="btn" onClick={() => playFrom(plan[plan.length - 1].fen, s.me)}>Gioca da qui</button></> : miss ? <button class="btn main" onClick={() => setMiss(null)}><Icon n="retry" />Riprova</button> : round === 1 && mineTurn ? <button class="btn" onClick={() => (setSlips(slips + 1), say(`La mossa è ${itSan(step.san)}`))}><Icon n="bulb" />Non me la ricordo</button> : null}</div>
        <Sheet san={plan.slice(0, at).map((p) => p.san)} at={at} go={() => {}} />
      </section>
    </div>
  );
}
/** Continua una posizione contro l'avversario su misura. */
export const playFrom = (fen: string, me: Color) => sit({ bot: 'misura', me, start: fen, coach: true });

function Master({ c }: { c: Classic }) {
  const plan = useMemo(() => { const x = new Chess(); x.loadPgn(c.moves); return x.history({ verbose: true }).map((m) => ({ before: m.before, fen: m.after, uci: m.from + m.to + (m.promotion ?? ''), san: m.san, by: m.color as Color })); }, [c]);
  const from = Math.min(8, plan.length - 6), [at, setAt] = useState(0), [on, setOn] = useState(false), [res, setRes] = useState<{ k: 'same' | 'good' | 'no'; mine: string } | null>(null), [wait, setWait] = useState(false), [pts, setPts] = useState<number[]>([]), [tip, setTip] = useState(false);
  const step = plan[at], end = at >= plan.length, mineTurn = on && !end && step.by === c.side && at >= from && !res;
  useEffect(() => { if (!on || end || mineTurn || res || wait) return; const t = setTimeout(() => (knockSan(step.san), setAt(at + 1)), at < from ? 420 : 750); return () => clearTimeout(t); }, [on, at, end, mineTurn, res, wait]);
  const score = pts.length ? Math.round((pts.reduce((a, b) => a + b, 0) / pts.length) * 100) : 0;
  useEffect(() => { if (end && pts.length) mark((k) => ({ masters: { ...k.masters, [c.id]: Math.max(score, k.masters[c.id] ?? 0) } })); }, [end]);
  const move = async (u: string) => {
    const r = playOn(step.before, u);
    knockSan(r.san);
    setTip(false);
    if (u === step.uci) { knock('good'); setPts([...pts, tip ? 0.5 : 1]); return setRes({ k: 'same', mine: r.san }); }
    setWait(true);
    try {
      const a = await analyze({ id: 'x', pgn: `[FEN "${step.before}"]\n1. ${sanOf(step.before, u)}` }, getLive(), { quality: 'fast' }), ok = r.mate || a.plies[0].loss < 5;
      setPts([...pts, ok ? 0.7 : 0]);
      knock(ok ? 'good' : 'bad');
      setRes({ k: ok ? 'good' : 'no', mine: r.san });
    } finally { setWait(false); }
  };
  const go1 = () => { setRes(null); knockSan(step.san); setAt(at + 1); }, who = c.side === 'w' ? c.white : c.black;
  const fen = at ? plan[at - 1].fen : plan[0].before, sh: Shape[] = res && res.k !== 'same' ? [{ from: sqIdx(step.uci.slice(0, 2)), to: sqIdx(step.uci.slice(2, 4)), kind: 'good' }] : tip ? [{ sq: sqIdx(step.uci.slice(0, 2)), kind: 'good' }] : [];
  return (
    <div class="desk">
      <section class="stage solo-stage"><Board fen={fen} view={c.side} last={at ? plan[at - 1].uci : null} shapes={sh} canMove={mineTurn && !wait ? c.side : null} onMove={mineTurn && !wait ? move : undefined} label={c.name} /></section>
      <section class="panel"><Head title={c.name} sub={`${c.white} – ${c.black}, ${c.year}`}>{pts.length > 0 && <span class="pill">{score}%</span>}</Head>
        <Voice title={!on ? `Sei ${who}` : end ? `${score}% come ${who}` : wait ? 'Controllo la tua…' : res ? (res.k === 'same' ? 'La stessa mossa' : res.k === 'good' ? 'Buona anche la tua' : `Lui ha trovato di meglio`) : mineTurn ? `Cosa gioca ${who}?` : 'Guarda'}>
          <p>{!on ? c.why : end ? (c.result === '1-0' ? 'Il Bianco vince.' : 'Il Nero vince.') + ' ' + c.why : res ? `${res.k === 'same' ? '' : `Tu ${itSan(res.mine)}. `}In partita: ${lower(sayMove(step.before, step.uci, c.side))}.` : mineTurn ? 'Muovi il pezzo che muoveresti tu.' : at ? `${sayMove(plan[at - 1].before, plan[at - 1].uci, c.side)}.` : 'Prime mosse.'}</p></Voice>
        <div class="acts pad">{!on ? <button class="btn main" onClick={() => setOn(true)}>Comincia</button> : end ? <><button class="btn main" onClick={() => (setAt(0), setPts([]), setRes(null))}>Rigiocala</button><button class="btn" onClick={() => go('impara')}>Un’altra partita</button></> : res ? <button class="btn main" onClick={go1}>Avanti</button> : mineTurn ? <button class="btn" disabled={tip} onClick={() => setTip(true)}><Icon n="bulb" />Che pezzo?</button> : null}</div>
        <Sheet san={plan.slice(0, at).map((p) => p.san)} at={at} go={() => {}} />
      </section>
    </div>
  );
}

type Mode = 'case' | 'mosse';
function Vision() {
  const [mode, setMode] = useState<Mode>('case'), [side, setSide] = useState<Color>('w'), [on, setOn] = useState(false), [left, setLeft] = useState(30000), [ok, setOk] = useState(0), [ko, setKo] = useState(0), [q, setQ] = useState<{ sq: number; fen: string; san: string; uci: string }>(ask('case')), [flash, setFlash] = useState<Record<number, string>>({}), over = useRef(false);
  function ask(m: Mode) {
    if (m === 'case') return { sq: Math.floor(Math.random() * 64), fen: '8/8/8/8/8/8/8/8 w - - 0 1', san: '', uci: '' };
    const xs = puzzles(), p = xs[Math.floor(Math.random() * Math.min(4000, xs.length))], ms = new Chess(p.fen).moves({ verbose: true }).filter((x) => !x.promotion), k = ms[Math.floor(Math.random() * ms.length)];
    return { sq: sqIdx(k.to), fen: p.fen, san: k.san, uci: k.from + k.to };
  }
  useEffect(() => { if (!on) return; over.current = false; const end = Date.now() + 30000, t = setInterval(() => { const x = end - Date.now(); setLeft(x); if (x <= 0) (clearInterval(t), setOn(false), (over.current = true)); }, 100); return () => clearInterval(t); }, [on]);
  useEffect(() => { if (!on && over.current) { knock('good'); mark((c) => ({ vision: { ...c.vision, [mode]: Math.max(ok, c.vision[mode] ?? 0) } })); } }, [on]);
  const hit = (good: boolean, sq: number) => { knock(good ? 'move' : 'bad'); setFlash({ [sq]: good ? 'hit' : 'miss' }); setTimeout(() => setFlash({}), 220); if (good) setOk((x) => x + 1), setQ(ask(mode)); else setKo((x) => x + 1); };
  const begin = () => { setOk(0); setKo(0); setQ(ask(mode)); setLeft(30000); setOn(true); };
  const turn = q.fen.split(' ')[1] as Color, view = mode === 'case' ? side : turn;
  return (
    <div class="desk">
      <section class="stage solo-stage"><Board bare fen={on || mode === 'mosse' ? q.fen : 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'} view={view} marks={flash} onTap={on && mode === 'case' ? (s) => hit(s === q.sq, s) : undefined} canMove={on && mode === 'mosse' ? turn : null} onMove={on && mode === 'mosse' ? (u) => hit(u.slice(0, 4) === q.uci, sqIdx(u.slice(2, 4))) : undefined} label="Occhio e notazione" /></section>
      <section class="panel"><Head title="Occhio e notazione" sub="Trenta secondi">{on && <span class={'pill time' + (left < 8000 ? ' low' : '')}>{Math.ceil(left / 1000)}</span>}</Head>
        {!on && <div class="tabs" role="tablist">{([['case', 'Trova la casa'], ['mosse', 'Fai la mossa']] as const).map(([k, n]) => <button key={k} role="tab" aria-selected={mode === k} onClick={() => (setMode(k), setQ(ask(k)), setOk(0), setKo(0), (over.current = false))}>{n}</button>)}</div>}
        <div class="call" aria-live="assertive">{on ? <b>{mode === 'case' ? sqName(q.sq) : itSan(q.san)}</b> : over.current ? <><b>{ok}</b><p>{ko ? `${ko} sbagliate. ` : 'Nessuno sbaglio. '}Record {club.value.vision[mode] ?? ok}</p></> : <p>{mode === 'case' ? 'Leggi il nome della casa e toccala. Le lettere vanno da sinistra a destra, i numeri dal Bianco verso il Nero.' : 'Leggi la mossa e falla. R è il re, D la donna, T la torre, A l’alfiere, C il cavallo; senza lettera è un pedone. La x vuol dire che prende.'}</p>}</div>
        {on && <p class="pad center">{ok} giuste{ko ? `, ${ko} sbagliate` : ''}</p>}
        <div class="acts pad">{!on && <><button class="btn main" onClick={begin}>{over.current ? 'Ancora' : 'Via'}</button>{mode === 'case' && <button class="btn" onClick={() => setSide(side === 'w' ? 'b' : 'w')}>Dal lato del {side === 'w' ? 'Nero' : 'Bianco'}</button>}</>}</div><div class="fill" />
      </section>
    </div>
  );
}

function Solo() {
  const lvl = club.value.vision.solo ?? 0, [n, setN] = useState(Math.min(9, 3 + Math.floor(lvl / 3))), [g, setG] = useState(() => makeSolo(n)), [b, setB] = useState(g.b), [left, setLeft] = useState<number[]>(() => new Array(64).fill(2)), [sel, setSel] = useState<number | null>(null), [past, setPast] = useState<{ b: string[]; left: number[] }[]>([]), [show, setShow] = useState(-1);
  const men = b.filter(Boolean).length, won = men === 1, stuck = !won && !b.some((p, i) => p && b.some((q, j) => q && soloOk(b, left, i, j)));
  const load = (k: number) => { const x = makeSolo(k); setN(k); setG(x); setB(x.b); setLeft(new Array(64).fill(2)); setPast([]); setSel(null); setShow(-1); };
  useEffect(() => { if (won && show < 0) (knock('good'), mark((c) => ({ vision: { ...c.vision, solo: (c.vision.solo ?? 0) + 1 } }))); }, [won]);
  const tap = (s: number) => {
    if (won) return;
    if (sel !== null && soloOk(b, left, sel, s)) { knock('take'); setPast([...past, { b, left }]); const r = soloMove(b, left, sel, s); setB(r.b), setLeft(r.left), setSel(null); }
    else setSel(b[s] && left[s] > 0 ? s : null);
  };
  useEffect(() => { if (show < 0 || show >= g.way.length) return; const t = setTimeout(() => { const [f, to] = g.way[show], r = soloMove(b, left, f, to); knock('take'); setB(r.b), setLeft(r.left), setShow(show + 1); }, 900); return () => clearTimeout(t); }, [show]);
  const marks: Record<number, string> = {};
  if (sel !== null) { marks[sel] = 'pick'; b.forEach((p, i) => p && soloOk(b, left, sel, i) && (marks[i] = 'hit')); }
  b.forEach((p, i) => p && left[i] === 0 && (marks[i] ??= 'spent'));
  return (
    <div class="desk">
      <section class="stage solo-stage"><Board fen={boardFen(b)} view="w" marks={marks} onTap={show < 0 ? tap : undefined} label="Solitario" /></section>
      <section class="panel"><Head title="Solitario" sub={`${n} pezzi, ${lvl} risolti`} />
        <Voice title={won && show < 0 ? 'Risolto' : show >= 0 ? 'Ecco una strada' : stuck ? 'Vicolo cieco' : `Restano ${men} pezzi`}><p>{show >= 0 ? 'Guarda l’ordine delle prese.' : won ? 'Il prossimo può essere un po’ più lungo.' : stuck ? 'Nessuna presa possibile. Torna indietro e cambia ordine.' : 'Ogni mossa deve essere una presa. Ogni pezzo può prendere due volte, poi si spegne. Il re non si può prendere.'}</p></Voice>
        <div class="acts pad">{won || show >= 0 ? <button class="btn main" onClick={() => load(Math.min(9, 3 + Math.floor((club.value.vision.solo ?? 0) / 3)))}>Prossimo</button> : <>{past.length > 0 && <button class={'btn' + (stuck ? ' main' : '')} onClick={() => { const p = past[past.length - 1]; setB(p.b), setLeft(p.left), setPast(past.slice(0, -1)), setSel(null); }}><Icon n="undo" />Indietro</button>}<button class="btn" onClick={() => { setB(g.b), setLeft(new Array(64).fill(2)), setPast([]), setSel(null), setShow(0); }}>Soluzione</button><button class="btn" onClick={() => load(n)}>Un altro</button></>}</div><div class="fill" />
      </section>
    </div>
  );
}
