import { Chess } from 'chess.js';
import { useEffect, useRef, useState } from 'preact/hooks';
import { sqIdx, type Color } from '../core/board';
import { mood } from '../core/coach';
import { getLive } from '../core/engine';
import { analyze, fenAt, humanMove, linesAt, sanOf, type Analysis, type Game } from '../core/game';
import { after, intro, outro, plan, react, type Ctx } from '../core/tutor';
import { CLS, HABIT, note, sayMove, type Shape } from '../core/words';
import { neural } from '../voice/neural';
import { analyses, assign, cast, ensure, games, go, grade, hold, homework, items, mine, phrase, profileNow, rate, ready, voice } from '../store';
import type { Line, Scene } from '../core/cast';
import { CAST, whoFor } from '../core/cast';
import { canTalk, hush, knock, knockSan, prepare, stage, talking as mouth, unlock, utter } from './audio';
import { Avatar, CastPicker, Voices } from './Cast';
import { readMove } from '../core/chat';
import { Board } from './Board';
import { ChatBar, Handoff, useChat, type Bubble } from './Chat';
import { Empty, Icon, versus } from './bits';

type Act = { t: 'move'; uci: string } | { t: 'hint' | 'tell' | 'next' | 'idle' };
type View = { fen: string; last: string | null; shapes: Shape[]; badge: { sq: number; mark: string; cls: string } | null };

export function Lesson({ id }: { id: string }) {
  const g = games.value.get(id), a = analyses.value.get(id);
  useEffect(() => { if (ready.value) ensure(id); }, [id, ready.value]);
  if (!g) return <Empty title="Questa partita non è qui"><button class="btn main" onClick={() => go('')}>Vai all'inizio</button></Empty>;
  if (!a) return <Empty title="Un attimo, la sto guardando"><p>Prima di parlarne la studio mossa per mossa.</p></Empty>;
  return <Room key={id} g={g} a={a} me={g.me ?? 'w'} />;
}

function Room({ g, a: a0, me }: { g: Game; a: Analysis; me: Color }) {
  // l'analisi può affinarsi mentre si parla: la lezione resta su quella con cui è iniziata
  const [a] = useState(a0);
  const [begun, setBegun] = useState(false), [bubbles, setChat] = useState<Bubble[]>([]);
  const [view, setView] = useState<View>({ fen: fenAt(a, a.plies.length), last: a.plies[a.plies.length - 1].uci, shapes: [], badge: null });
  const [mode, setMode] = useState<'talk' | 'ask' | 'wait' | 'done'>('talk'), [step, setStep] = useState({ i: 0, n: 0 }), [hints, setHints] = useState(0);
  const life = useRef(new AbortController()), line = useRef<AbortController | null>(null), inbox = useRef<((x: Act) => void) | null>(null), at = useRef(0), log = useRef<HTMLDivElement>(null);
  useEffect(() => () => (life.current.abort(), hush()), []);
  useEffect(() => { log.current?.scrollTo({ top: 1e6, behavior: 'smooth' }); }, [bubbles]);

  const gate = useRef<{ p: Promise<void>; open: () => void } | null>(null), [paused, setPaused] = useState(false), kept = useRef<View | null>(null);
  const quiz = useRef<string | null>(null), where = useRef(0);
  const dead = () => life.current.signal.aborted;
  /** Una domanda a metà discorso ferma la lezione, che poi riprende da dove era. */
  const pause = () => {
    if (gate.current || mode === 'ask' || mode === 'done') return;
    let open = () => {};
    gate.current = { p: new Promise<void>((ok) => (open = ok)), open: () => open() };
    kept.current = view;
    setPaused(true);
  };
  const resume = () => {
    chat.stop();
    if (kept.current) setView(kept.current);
    kept.current = null;
    setPaused(false);
    gate.current?.open();
    gate.current = null;
  };
  const draw = (shapes: Shape[]) => setView((v) => ({ ...v, shapes }));
  const chat = useChat(() => ({ fen: view.fen, me, a, ply: where.current, g, quiz: mode === 'ask' ? quiz.current : null }), { show: draw, line: () => {} }, { log: bubbles, set: setChat });
  const talk = (q: string) => {
    const t = q.toLowerCase().trim();
    if (paused && /^(avanti|continua|riprendi|andiamo|ok|va bene|vai)\b/.test(t)) return resume();
    if (mode === 'talk' && !paused && /^(avanti|continua|ok|vai|capito)\b/.test(t)) return shut();
    if (mode === 'ask') {
      if (/indizio|aiut/.test(t)) return act({ t: 'hint' });
      if (/soluzione|mostra|arrendo|non (lo )?so|dimmela|dimmelo/.test(t)) return act({ t: 'tell' });
      // "cavallo in f3" detto a voce vale come mossa
      const u = /\?|perch|se |cosa|chi /.test(t) ? null : readMove(view.fen, q);
      if (u) return act({ t: 'move', uci: u });
    }
    shut();
    pause();
    chat.ask(q);
  };
  const sleep = (ms: number) => new Promise<void>((ok) => { const t = setTimeout(ok, ms); life.current.signal.addEventListener('abort', () => (clearTimeout(t), ok()), { once: true }); });
  const shut = () => line.current?.abort();
  /** Una battuta: compare subito scritta e viene letta. Si può interrompere in ogni momento. */
  const say = async (x: Line | string, scene: Scene = 'chat') => {
    const l = typeof x === 'string' ? stage(scene, x) : x;
    await gate.current?.p;
    if (dead()) return;
    shut();
    const c = (line.current = new AbortController());
    life.current.signal.addEventListener('abort', () => c.abort(), { once: true });
    setChat((x) => [...x, { who: 'coach', text: l.text, by: l.by }]);
    await utter(l, c.signal);
  };
  const act = (x: Act) => {
    chat.stop();
    shut();
    const f = inbox.current;
    inbox.current = null;
    f?.(x);
  };
  /** Aspetta quello che fai tu; se resti fermo a lungo, lo nota. */
  const listen = (idle: number) => new Promise<Act>((ok) => {
    const t = idle ? setTimeout(() => act2({ t: 'idle' }), idle) : 0;
    const act2 = (x: Act) => (clearTimeout(t), (inbox.current = null), ok(x));
    inbox.current = act2;
    life.current.signal.addEventListener('abort', () => (clearTimeout(t), ok({ t: 'next' })), { once: true });
  });
  /** Le mosse dell'istruttore. Se la lezione è in pausa non toccano la scacchiera: si vedranno alla ripresa. */
  const put = (v: View | ((x: View) => View)) => {
    if (gate.current) kept.current = typeof v === 'function' ? v(kept.current ?? view) : v;
    else setView(v);
  };
  const show = (ply: number, shapes: Shape[] = [], badge = false) => {
    const p = ply ? a.plies[ply - 1] : null;
    where.current = ply;
    put({ fen: fenAt(a, ply), last: p?.uci ?? null, shapes, badge: badge && p ? { sq: sqIdx(p.uci.slice(2, 4)), mark: CLS[p.cls].mark, cls: p.cls } : null });
  };
  const travel = async (to: number) => {
    if (to < at.current) (at.current = to), show(to);
    const gap = to - at.current, ms = gap > 24 ? 110 : gap > 10 ? 190 : 340;
    while (at.current < to && !dead()) {
      await gate.current?.p;
      at.current++;
      show(at.current);
      if (gap <= 24 || to - at.current < 6) knockSan(a.plies[at.current - 1].san);
      await sleep(ms);
    }
  };
  const playLine = async (fen: string, ucis: string[], lines: Line[]) => {
    let f = fen;
    for (const [i, u] of ucis.entries()) {
      if (dead()) return;
      const c = new Chess(f), m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] ?? 'q' });
      f = c.fen();
      knockSan(m.san);
      put({ fen: f, last: u, shapes: [], badge: null });
      await say(lines[i]);
      await sleep(250);
    }
  };

  const lineTexts = (fen: string, ucis: string[]) => {
    const c = new Chess(fen);
    return ucis.map((u) => {
      const text = sayMove(c.fen(), u, me);
      c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] ?? 'q' });
      return stage('line', text + '.');
    });
  };

  /** Il copione: si decide prima di cominciare, così la voce prepara le battute mentre scegli, mentre i pezzi si muovono o mentre pensi. */
  const script = () => {
    const m = mood(mine.value), fresh = m && Date.now() / 1000 - m.lastEnd < 3600;
    const ctx: Ctx = { items: items.value, home: homework.value, avg: items.value.length >= 5 ? profileNow.value?.acc ?? null : null, hour: new Date().getHours(), streak: fresh ? m.streak : 0 };
    const beats = plan(a, me, phrase), asks = beats.filter((b) => b.kind === 'ask').length;
    const lost = g.outcome === 'loss', opening = intro(a, g, me, ctx, phrase).map((t, i) => stage(i ? (t.includes('Ti ricordi') ? 'habit' : 'chat') : lost ? 'loss' : g.outcome === 'win' ? 'win' : 'open', t));
    const lines = beats.map((b) => (b.kind === 'ask' ? stage('stop', b.question) : stage('praise', b.text)));
    return { ctx, beats, asks, opening, lines };
  };
  const ready1 = useRef<ReturnType<typeof script> | null>(null), awake = neural.value.s === 'ready';
  useEffect(() => {
    if (begun) return;
    ready1.current = script();
    prepare([...ready1.current.opening, ...ready1.current.lines.slice(0, 1)]);
  }, [cast.value, awake, rate.value]);
  useEffect(() => { hold.value = begun && awake && mode !== 'done'; return () => { hold.value = false; }; }, [begun, awake, mode === 'done']);
  const run = async () => {
    setBegun(true);
    const { ctx, beats, asks, opening, lines } = ready1.current ?? script();
    let right = 0;
    const told = new Set<string>();
    setStep({ i: 0, n: beats.length });
    at.current = 0;
    show(0);
    prepare([...opening, ...lines.slice(0, 1)]);
    for (const t of opening) await say(t);
    for (const [k, b] of beats.entries()) {
      if (dead()) return;
      setStep({ i: k + 1, n: beats.length });
      if (b.kind === 'say') {
        await travel(b.ply);
        show(b.ply, b.shapes, true);
        prepare([lines[k], ...lines.slice(k + 1, k + 2)]);
        await say(lines[k]);
        await sleep(400);
        continue;
      }
      await travel(b.ply - 1);
      const fen = fenAt(a, b.ply - 1);
      let tries = 0, tips = 0, solved = false, first = false, nudged = false;
      setHints(0);
      await gate.current?.p;
      quiz.current = b.hint.text;
      setMode('ask');
      say(lines[k]);
      const then = after(a, g, b.ply, me, ctx.items, true, !told.has(b.tag)), again = then.includes('già successo');
      const story: Line = { by: whoFor(cast.value, again ? 'habit' : 'why'), scene: again ? 'habit' : 'why', text: then };
      const tip = [stage('hint', b.hint.text), stage('hint', b.piece.text)], idle = stage('idle', phrase('idle', ['Prenditi il tuo tempo. Se vuoi un indizio, chiedi.', 'Nessuna fretta: guarda scacchi, prese e minacce, in quest’ordine.']));
      prepare([lines[k], tip[0], story, ...lines.slice(k + 1, k + 2), tip[1]]);
      for (;;) {
        const x = await listen(nudged ? 0 : 35000);
        if (dead()) return;
        if (x.t === 'idle') {
          nudged = true;
          say(idle);
        } else if (x.t === 'hint') {
          tips++;
          const h = tips === 1 ? b.hint : b.piece, first = tips === 1 ? 0 : 1;
          setHints(tips);
          put((v) => ({ ...v, shapes: h.shapes }));
          say(tip[first]);
        } else if (x.t === 'move') {
          tries++;
          setMode('wait');
          const san = sanOf(fen, x.uci);
          knockSan(san);
          setChat((c) => [...c, { who: 'you', text: sayMove(fen, x.uci, me) }]);
          const t = await analyze({ id: 'lezione', pgn: `[FEN "${fen}"]\n1. ${san}` }, getLive(), { quality: 'normal' });
          if (dead()) return;
          const r = react(a, b.ply, me, x.uci, t, tries, phrase);
          put({ fen: t.plies[0].fen, last: x.uci, shapes: r.shapes, badge: null });
          knock(r.ok ? 'good' : 'bad');
          if (r.ok) {
            solved = true;
            first = tries === 1 && !tips;
            await say(r.text, first ? 'wow' : 'yes');
            break;
          }
          await say(r.text, tries >= 2 ? 'stuck' : 'no');
          put({ fen, last: b.ply > 1 ? a.plies[b.ply - 2].uci : null, shapes: [], badge: null });
          setMode('ask');
        } else {
          setMode('talk');
          const ls = linesAt(a, b.ply - 1), best = b.mate ? ls[0] : humanMove(fen, ls, me, a.plies[b.ply - 1].uci)!.line, ucis = best.pv.slice(0, b.mate ? b.mate * 2 - 1 : 3), said = lineTexts(fen, ucis);
          prepare([...said, story, ...lines.slice(k + 1, k + 2)]);
          await say(phrase('tell', ['Va bene, guarda.', 'Te la mostro io.', 'Nessun problema, eccola.']), 'tell');
          await playLine(fen, ucis, said);
          break;
        }
      }
      setMode('talk');
      if (solved) right++;
      grade(`${g.id}-${b.ply}`, first);
      await sleep(300);
      at.current = b.ply;
      show(b.ply, note(a, b.ply, me).shapes, true);
      await say(after(a, g, b.ply, me, ctx.items, solved, !told.has(b.tag)), again ? 'habit' : 'why');
      told.add(b.tag);
      await sleep(300);
    }
    await travel(a.plies.length);
    const end = outro(beats, right, asks, ctx, phrase);
    if (end.tag) assign(end.tag);
    const last = end.text.map((t, i) => stage(/stacca|È tardi/.test(t) ? 'rest' : i ? 'home' : 'end', t));
    prepare(last);
    for (const t of last) await say(t);
    if (!dead()) setMode('done');
  };

  const host = mouth.value ?? [...bubbles].reverse().find((b) => b.by)?.by ?? 'viola';
  return (
    <div class="solo room">
      <section class="stage">
        <Board fen={view.fen} view={me} last={view.last} shapes={view.shapes} badge={view.badge} canMove={mode === 'ask' ? me : null} onMove={mode === 'ask' ? (uci) => act({ t: 'move', uci }) : undefined} label="Lezione" />
      </section>
      <section class="talk">
        <div class="tutor">
          <header>{begun && <Avatar who={host} />}<h1>{begun ? (g.me ? "Contro " : "") + versus(g) : 'Rivediamola insieme'}</h1>
            <button class="btn" aria-pressed={voice.value === 'on'} onClick={() => ((voice.value = voice.value === 'on' ? 'off' : 'on'), shut())} aria-label={voice.value === 'on' ? 'Spegni la voce' : 'Accendi la voce'}><Icon n={voice.value === 'on' ? 'sound' : 'mute'} /></button></header>
          {!begun ? (
            <div class="open">
              <p>Mi fermo solo dove conta, ti faccio una domanda e aspetto la tua mossa sulla scacchiera. Puoi interrompermi e farmi domande quando vuoi, scritte o a voce.</p>
              <div class="row"><button class="btn main" onClick={() => (unlock(), run())}><Icon n="play" />Cominciamo</button><button class="btn" onClick={() => go('partita/' + g.id)}>La guardo da solo</button></div>
              {voice.value === 'on' && !canTalk() && <Voices />}
              <h2>Con chi la guardi?</h2>
              <CastPicker />
            </div>
          ) : (
            <>
              <div class="log" ref={log} aria-live="polite">{bubbles.map((b, i) => <p key={i} class={b.who + (i === bubbles.length - 1 ? ' last' : '')}>{b.by && b.by !== bubbles[i - 1]?.by && <span class="name"><Avatar who={b.by} small />{CAST[b.by].name}</span>}{b.text}{b.more && <Handoff b={b} />}</p>)}</div>
              <div class="row acts">
                {mode === 'ask' && <><b>Tocca a te: muovi sulla scacchiera</b>{hints < 2 && <button class="btn" onClick={() => act({ t: 'hint' })}>{hints ? 'Che pezzo?' : 'Un indizio'}</button>}<button class="btn" onClick={() => act({ t: 'tell' })}>Mostramela</button></>}
                {mode === 'wait' && <span class="soft">Ci penso…</span>}
                {mode === 'talk' && (paused ? <button class="btn main" onClick={resume}>Riprendi la lezione</button> : <button class="btn" onClick={shut}>Ho capito, avanti</button>)}
                {mode === 'done' && <>{homework.value && <button class="btn main" onClick={() => go('allenamento/errori/' + homework.value!.tag)}>Allena: {HABIT[homework.value.tag].name.toLowerCase()}</button>}<button class="btn" onClick={() => go('partita/' + g.id)}>Riguarda la partita</button><button class="btn" onClick={() => go('')}>Fine</button></>}
                {mode !== 'done' && step.n > 0 && <span class="soft steps">{step.i ? `${step.i} di ${step.n}` : ''}</span>}
              </div>
              <ChatBar chat={chat} onSend={talk} tips={mode === 'ask' ? ['Cosa minaccia?', 'Chi sta vincendo?'] : ['Perché?', 'Cosa minaccia?', 'Chi sta vincendo?']} />
            </>
          )}
        </div>
      </section>
    </div>
  );
}
