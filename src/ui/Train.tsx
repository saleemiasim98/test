import { useEffect, useMemo, useState } from 'preact/hooks';
import { parseBoard, sqIdx } from '../core/board';
import { BASICS, basicFen, eyePositions, unfinished, type Drill, type EyePos } from '../core/coach';
import { getLive } from '../core/engine';
import { analyze, sanOf } from '../core/game';
import { HABIT, itSan, note, sayMove, type Demo, type Shape } from '../core/words';
import { addEye, cards, drillsNow, dueNow, eyeRuns, go, grade, items, route } from '../store';
import { knock, knockSan } from './audio';
import { Board } from './Board';
import { DemoSteps, useDemo } from './Demo';
import { Bar, day, Empty } from './bits';
import { PlayOut } from './Play';

export function Train() {
  const [, sub, arg] = route.value.split('/');
  if (sub === 'errori') return <Drills only={arg} />;
  if (sub === 'occhio') return <Eye />;
  if (sub === 'chiudi') return <Finish which={arg} />;
  const due = dueNow.value.length, all = drillsNow.value, learned = all.filter((d) => (cards.value.get(d.id)?.box ?? 0) >= 3).length;
  const uf = unfinished(items.value), eye = eyeRuns.value, lastEye = eye[eye.length - 1];
  return (
    <div class="page">
      <h1>Allenamento</h1>
      <p class="lead">Niente esercizi presi da un libro: qui ci sono solo posizioni tue.</p>
      {!items.value.length && <p class="ask">Analizza qualche partita e questa pagina si riempie da sola. I finali di base sono già pronti.</p>}
      <div class="gyms">
        <section>
          <h2>I tuoi errori</h2>
          <p>Torni nel punto in cui hai sbagliato e cerchi di meglio. Quelli che risolvi tornano dopo qualche giorno, quelli che sbagli tornano subito.</p>
          <p><strong>{due}</strong> da fare oggi, <strong>{learned}</strong> imparati su {all.length}</p>
          {all.length > 0 && <Bar v={(learned / all.length) * 100} tone="good" />}
          <button class="btn main" disabled={!due} onClick={() => go('allenamento/errori')}>{due ? 'Allena gli errori' : all.length ? 'Per oggi hai finito' : 'Ancora vuoto'}</button>
        </section>
        <section>
          <h2>Colpo d'occhio</h2>
          <p>Una posizione alla volta: tocca tutti i pezzi che si possono prendere guadagnandoci, tuoi e suoi. Allena a vedere gli attacchi da lontano, prima ancora di pensare.</p>
          <p>{lastEye ? <>Ultima volta: <strong>{lastEye.found} su {lastEye.total}</strong> trovati, {lastEye.secs} secondi a posizione</> : 'Un giro sono 8 posizioni, circa due minuti.'}</p>
          {eye.length > 1 && <div class="spark" role="img" aria-label="Pezzi trovati nelle ultime prove">{eye.slice(-14).map((r) => <i key={r.at} title={`${r.found} su ${r.total}`} style={{ height: Math.max(6, (r.found / Math.max(1, r.total)) * 100) + '%' }} />)}</div>}
          <button class="btn main" disabled={eyePositions(items.value).length < 8} onClick={() => go('allenamento/occhio')}>Inizia un giro</button>
        </section>
        <section>
          <h2>Chiudi la partita</h2>
          <p>Le posizioni che avevi in pugno e non hai vinto. Le rigiochi contro il motore finché non dai matto.</p>
          {uf.length > 0 ? <div class="minis">{uf.slice(0, 4).map((u) => <button key={u.ref.game} onClick={() => go('allenamento/chiudi/' + u.ref.game)}><Board small fen={u.fen} view={u.me} /><span>{u.foe}, {day(u.at)}</span></button>)}</div> : <p class="soft">Nessuna partita vinta e lasciata andare, per ora.</p>}
          <h3>Finali di base</h3>
          <div class="row">{BASICS.map((b) => <button key={b.id} class="btn" onClick={() => go('allenamento/chiudi/' + b.id)}>{b.name}</button>)}</div>
        </section>
      </div>
    </div>
  );
}

const Quit = () => <button class="btn" onClick={() => go('allenamento')}>Esci</button>;

function Drills({ only }: { only?: string }) {
  // la lista si fissa all'ingresso: altrimenti cambierebbe sotto le mani a ogni risposta
  const list = useMemo(() => (only ? drillsNow.value.filter((d) => d.tags.includes(only as never) || d.ref.game === only) : dueNow.value).slice(0, 12), [only]);
  const [i, setI] = useState(0), [score, setScore] = useState(0);
  if (!list.length) return <Empty title="Nessun esercizio qui"><p>Analizza altre partite oppure torna domani.</p><Quit /></Empty>;
  if (i >= list.length) return <Empty title={`${score} su ${list.length} al primo colpo`}><p>{score === list.length ? 'Perfetto. Questi errori li hai capiti davvero.' : 'Quelli sbagliati tornano presto: è così che restano in testa.'}</p><div class="row"><Quit /></div></Empty>;
  return <One key={list[i].id} d={list[i]} head={`${i + 1} di ${list.length}`} next={(ok) => (ok && setScore(score + 1), setI(i + 1))} />;
}

function One({ d, head, next }: { d: Drill; head: string; next: (ok: boolean) => void }) {
  const [state, setState] = useState<'ask' | 'wait' | 'wrong' | 'right' | 'shown'>('ask');
  const [first, setFirst] = useState<boolean | null>(null), [tip, setTip] = useState(0);
  const [msg, setMsg] = useState<string[]>([]), [fen, setFen] = useState(d.fen), [last, setLast] = useState<string | null>(null), [shapes, setShapes] = useState<Shape[]>([]);
  const [demo, setDemo] = useState<Demo | null>(null), dm = useDemo(demo, d.me);
  const settle = (ok: boolean) => { if (first === null) (setFirst(ok), grade(d.id, ok)); };
  const attempt = async (uci: string) => {
    const san = sanOf(d.fen, uci);
    knockSan(san);
    setLast(uci);
    setShapes([]);
    if (!d.ok.some((o) => o.slice(0, 4) === uci.slice(0, 4))) {
      setState('wait');
      const a = await analyze({ id: 'x', pgn: `[FEN "${d.fen}"]\n1. ${san}` }, getLive(), { quality: 'normal' });
      setFen(a.plies[0].fen);
      if (a.plies[0].loss > 5 || a.plies[0].cls === 'miss') {
        const n = note(a, 1, d.me);
        knock('bad');
        settle(false);
        setShapes(n.shapes);
        setMsg(n.text.filter((t) => !t.startsWith('Meglio')).slice(0, 2));
        return setState('wrong');
      }
    } else {
      setFen(d.fen);
      setTimeout(() => setDemo({ label: '', start: d.fen, ucis: uci.slice(0, 4) === d.best.slice(0, 4) ? d.pv.slice(0, d.mate ? 9 : 4) : [uci], tone: 'good' }), 0);
    }
    knock('good');
    settle(true);
    setMsg([`${sayMove(d.fen, uci, d.me)}. ${d.mate ? 'È la strada del matto.' : 'Questa andava bene.'}`]);
    setState('right');
  };
  const again = () => { setFen(d.fen); setLast(null); setShapes([]); setMsg([]); setState('ask'); };
  const show = () => { settle(false); setState('shown'); setShapes([]); setDemo({ label: '', start: d.fen, ucis: d.pv.slice(0, d.mate ? 9 : 4), tone: 'good' }); };
  const f = sqIdx(d.best.slice(0, 2));
  const ask = HABIT[d.tags.find((t) => t !== 'far') ?? 'enprise'].ask;
  return (
    <div class="solo">
      <section class="stage"><Board fen={demo ? dm.fen : fen} view={d.me} last={demo ? dm.uci : last} shapes={demo ? [] : tip > 1 && state === 'ask' ? [{ sq: f, kind: 'good' }] : shapes} canMove={state === 'ask' ? d.me : null} onMove={state === 'ask' ? attempt : undefined} label="Esercizio" /></section>
      <section class="talk"><div class="note">
        <p class="soft">{head}. Contro {d.foe}, mossa {d.no}, {day(d.at)}</p>
        <h1>{d.mate ? `Muovi tu: matto in ${d.mate}` : `Muovi tu: trova di meglio di ${itSan(d.played)}`}</h1>
        {state === 'ask' && <>
          {tip > 0 && <p class="ask"><strong>{ask}</strong></p>}
          <div class="row">{tip < 2 && <button class="btn" onClick={() => setTip(tip + 1)}>{tip ? 'Che pezzo muovo?' : 'Un indizio'}</button>}<button class="btn" onClick={show}>Mostra la soluzione</button><Quit /></div>
        </>}
        {state === 'wait' && <p>Controllo…</p>}
        {state === 'wrong' && <><p class="verdict no">Non questa.</p>{msg.map((m) => <p key={m}>{m}</p>)}<div class="row"><button class="btn main" onClick={again}>Riprova</button><button class="btn" onClick={show}>Mostra la soluzione</button></div></>}
        {(state === 'right' || state === 'shown') && <>
          {state === 'right' && <p class="verdict ok">{msg[0]}</p>}
          {demo && <DemoSteps demo={dm} title="La sequenza" tone="good" close="Prossimo" onClose={() => next(first === true)} />}
          {!demo && <button class="btn main" onClick={() => next(first === true)}>Prossimo</button>}
          <button class="link" onClick={() => go(`partita/${d.ref.game}/${d.ref.ply}`)}>Rivedi il momento nella partita</button>
        </>}
      </div></section>
    </div>
  );
}

function Eye() {
  const pick = () => {
    const all = eyePositions(items.value), out: EyePos[] = [], used = new Set<string>();
    while (out.length < 8 && all.length) {
      const [x] = all.splice(Math.floor(Math.random() * all.length), 1);
      if (used.has(x.ref.game) && all.length > 40) continue;
      used.add(x.ref.game);
      out.push(x);
    }
    return out;
  };
  const [set, setSet] = useState(pick), [i, setI] = useState(0), [sel, setSel] = useState<number[]>([]), [shown, setShown] = useState(false);
  const [t0, setT0] = useState(Date.now()), [sum, setSum] = useState({ found: 0, total: 0, wrong: 0, ms: 0 });
  const p = set[i];
  useEffect(() => {
    if (i === set.length && set.length) addEye({ at: Date.now(), found: sum.found, total: sum.total, wrong: sum.wrong, secs: Math.round(sum.ms / 1000 / set.length) });
  }, [i]);
  if (!set.length) return <Empty title="Servono più partite analizzate"><Quit /></Empty>;
  if (!p) return (
    <Empty title={`${sum.found} su ${sum.total} trovati`}>
      <p>{sum.wrong ? `${sum.wrong} segnati per sbaglio. ` : ''}{Math.round(sum.ms / 1000 / set.length)} secondi a posizione. {sum.found / Math.max(1, sum.total) > 0.85 ? 'Occhio ottimo.' : 'Segui con lo sguardo le diagonali degli alfieri e della donna, fino in fondo.'}</p>
      <div class="row"><button class="btn main" onClick={() => { setSet(pick()); setI(0); setSum({ found: 0, total: 0, wrong: 0, ms: 0 }); setSel([]); setShown(false); setT0(Date.now()); }}>Un altro giro</button><Quit /></div>
    </Empty>
  );
  const b = parseBoard(p.fen), good = new Set(p.targets.map((t) => t.sq)), view = items.value.find((x) => x.g.id === p.ref.game)?.g.me ?? 'w';
  const marks: Record<number, string> = {};
  sel.forEach((s) => (marks[s] = shown ? (good.has(s) ? 'hit' : 'miss') : 'pick'));
  if (shown) p.targets.forEach((t) => !sel.includes(t.sq) && (marks[t.sq] = 'forgot'));
  const done = () => {
    const found = p.targets.filter((t) => sel.includes(t.sq)).length, wrong = sel.length - found;
    knock(found === p.targets.length && !wrong ? 'good' : 'bad');
    setSum({ found: sum.found + found, total: sum.total + p.targets.length, wrong: sum.wrong + wrong, ms: sum.ms + Date.now() - t0 });
    setShown(true);
  };
  const left = p.targets.filter((t) => !sel.includes(t.sq)).length;
  return (
    <div class="solo">
      <section class="stage"><Board fen={p.fen} view={view} marks={marks} label="Colpo d'occhio" shapes={shown ? p.targets.map((t) => ({ from: t.by, to: t.sq, kind: sel.includes(t.sq) ? ('good' as const) : ('bad' as const) })) : []}
        onTap={shown ? undefined : (s) => b[s] && b[s].toLowerCase() !== 'k' && setSel(sel.includes(s) ? sel.filter((x) => x !== s) : [...sel, s])} /></section>
      <section class="talk"><div class="note">
        <p class="soft">{i + 1} di {set.length}</p>
        <h1>Quali pezzi sono in pericolo?</h1>
        {!shown ? <><p>Tocca ogni pezzo, bianco o nero, che l'altro potrebbe prendere guadagnandoci. I pedoni e i re non contano.</p><div class="row"><button class="btn main" onClick={done}>{sel.length ? 'Controlla' : 'Non ne vedo'}</button><Quit /></div></>
          : <><p class={'verdict ' + (left ? 'no' : 'ok')}>{left ? (left === 1 ? 'Te n’è sfuggito uno.' : `Te ne sono sfuggiti ${left}.`) : 'Li hai visti tutti.'}</p><p>Le frecce mostrano chi attacca chi.</p><button class="btn main" onClick={() => { setI(i + 1); setSel([]); setShown(false); setT0(Date.now()); }}>Avanti</button></>}
      </div></section>
    </div>
  );
}

function Finish({ which }: { which: string }) {
  const b = BASICS.find((x) => x.id === which), [k, setK] = useState(0);
  const fen = useMemo(() => (b ? basicFen(b.pieces) : ''), [which, k]);
  if (b) return <PlayOut fen={fen} me="w" level="perfetto" title={b.name} intro={b.tip} exits={<><button class="btn" onClick={() => setK(k + 1)}>Nuova posizione</button><Quit /></>} />;
  const u = unfinished(items.value).find((x) => x.ref.game === which);
  if (!u) return <Empty title="Posizione non trovata"><Quit /></Empty>;
  return <PlayOut fen={u.fen} me={u.me} level="umano" title={`Chiudi contro ${u.foe}`} intro={`Mossa ${u.no}: qui stavi vincendo, ma la partita è scappata. Portala al matto. Se sei avanti, cambia i pezzi e non avere fretta.`}
    exits={<><button class="btn" onClick={() => go(`partita/${u.ref.game}/${u.ref.ply}`)}>Rivedi la partita</button><Quit /></>} />;
}
