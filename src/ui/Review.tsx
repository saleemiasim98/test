// La revisione: un solo posto dove guardare. L'istruttore in cima commenta ogni mossa, i pezzi sono sempre liberi.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { control, hanging, openedLines, other, parseBoard, sqIdx, type Color } from '../core/board';
import type { Line, Scene } from '../core/cast';
import { CAST } from '../core/cast';
import { foeName, mood } from '../core/coach';
import { getLive } from '../core/engine';
import { accOf, analyze, evAt, fenAt, forSide, isSerious, linesAt, moveNo, moverOf, sanOf, winAt, type Analysis, type Cls, type Game } from '../core/game';
import { planFor } from '../core/openings';
import { bag, habitLine, intro, quiz, react, type Ctx, type Quiz } from '../core/tutor';
import { annotated, CLS, evText, HABIT, headline, keyMoments, note, story, walk, type Demo, type Shape } from '../core/words';
import { inClaude } from '../platform';
import { analyses, arrows, askFirst, assign, cast, ensure, failed, games, go, grade, hold, homework, items, job, keysFor, mine, phrase, profileNow, ready, reply, say as toast, talk, voice } from '../store';
import { neural } from '../voice/neural';
import { canTalk, hush, knock, knockSan, prepare, stage as cue, unlock, utter } from './audio';
import { Board } from './Board';
import { Avatar, rouse, Voices } from './Cast';
import { ChatBar, Handoff, useChat } from './Chat';
import { day, Empty, Icon, Mark, Res, useKeys, versus } from './bits';
import { Engine, Mine, Moves, Player, Report, Rich, River, Settings, useLines, type Cur, type Var } from './parts';

/** Le prove e gli errori corretti restano finché l'app è aperta: si può uscire e tornare. */
const trials = new Map<string, Var[]>(), mended = new Map<string, Set<number>>();
type Lens = 'off' | 'danger' | 'lines' | 'control';
const LENS: [Lens, string, string][] = [
  ['danger', 'In pericolo', 'In rosso i tuoi pezzi che lui può prendere guadagnandoci, in verde i suoi.'],
  ['lines', 'Linee aperte', 'Le linee aperte dall’ultima mossa: quello che di solito sfugge.'],
  ['control', 'Controllo', 'Verde dove comandi tu, rosso dove comanda lui.'],
];
type Say = { id: string; cls: Cls | null; head: string; text: string[]; scene: Scene; key: boolean; shapes: Shape[]; habit?: string; loud?: boolean };
type Try = { ply: number; q: Quiz; tries: number; tips: number; msg: { text: string; shapes: Shape[]; ok: boolean; a: Analysis } | null; busy: boolean };

export function Review({ id }: { id: string }) {
  const [gid, plyStr] = id.split('/');
  const g = games.value.get(gid), a = analyses.value.get(gid), j = job.value?.id === gid ? job.value : null;
  useEffect(() => { if (ready.value) ensure(gid); }, [gid, ready.value]);
  if (!ready.value) return null;
  if (!g) return <Empty title="Questa partita non è qui"><p>Le partite restano nel browser in cui le hai aperte. Incolla di nuovo il PGN dalla pagina iniziale.</p><button class="btn main" onClick={() => go('')}>Vai all'inizio</button></Empty>;
  if (!a) return <Loading g={g} done={j?.done ?? 0} total={j?.total ?? 0} />;
  return <Room key={gid} g={g} a={a} start={Number(plyStr) || 0} refining={!!j} />;
}

function Loading({ g, done, total }: { g: Game; done: number; total: number }) {
  return (
    <div class="loading">
      <h1>{versus(g)}</h1>
      {failed.value ? <><p>L'analisi non è partita: {failed.value}. Se il browser è vecchio, aggiornalo e riprova.</p><div class="row"><button class="btn main" onClick={() => ensure(g.id)}>Riprova</button></div></> : <p class="soft">{total ? `Guardo la posizione ${done} di ${total}` : 'Accendo il motore'}</p>}
      <span class="meter lamp"><i style={{ width: (total ? (done / total) * 100 : 2) + '%' }} /></span>
    </div>
  );
}

function Room({ g, a, start, refining }: { g: Game; a: Analysis; start: number; refining: boolean }) {
  const n = a.plies.length;
  const [me, setMe] = useState<Color>(g.me ?? 'w'), [flip, setFlip] = useState(false), view = flip ? other(me) : me;
  const [cur, setCur] = useState<Cur>({ ply: Math.min(start, n), v: null, k: 0 });
  const [part, setPart] = useState<'home' | 'walk' | 'end'>(start ? 'walk' : 'home'), [tab, setTab] = useState<'coach' | 'lab'>('coach');
  const [vars, setVars] = useState<Var[]>(trials.get(g.id) ?? []);
  const [demo, setDemo] = useState<{ d: Demo; at: number; auto: boolean } | null>(null), [drill, setDrill] = useState<Try | null>(null);
  const [busy, setBusy] = useState(false), [sheet, setSheet] = useState(false), [spot, setSpot] = useState<Shape[]>([]), [lens, setLens] = useState<Lens>('off');
  const [moving, setMoving] = useState(false), [playing, setPlaying] = useState(false), [asked, setAsked] = useState(false);
  const fixed = useRef(mended.get(g.id) ?? new Set<number>()), trip = useRef<AbortController | null>(null), awake = useRef(false), memo = useRef(new Map<string, Line>());
  mended.set(g.id, fixed.current);
  const keep = (vs: Var[]) => (trials.set(g.id, vs), setVars(vs));

  const keys = useMemo(() => {
    const k = keyMoments(a, me, 8, keysFor.value === 'me');
    return a.book >= 3 && a.book < n ? [...new Set([a.book, ...k])].sort((x, y) => x - y) : k;
  }, [a, me, keysFor.value]);
  const ctx = useMemo<Ctx>(() => {
    const m = mood(mine.value), fresh = m && Date.now() / 1000 - m.lastEnd < 3600;
    return { items: items.value, home: homework.value, avg: items.value.length >= 5 ? profileNow.value?.acc ?? null : null, hour: new Date().getHours(), streak: fresh ? m.streak : 0 };
  }, []);
  const opening = useMemo(() => ({ hello: intro(a, g, me, ctx, phrase), tale: story(a, g, me) }), [me, a]);

  // ---- dove siamo
  const vr = cur.v === null ? null : vars.find((v) => v.id === cur.v) ?? null, node = vr ? vr.steps[cur.k] : null;
  const path = useMemo(() => (demo ? walk(demo.d, me) : null), [demo?.d, me]);
  const drillFen = drill ? fenAt(a, drill.ply - 1) : '';
  const fen = path && demo ? (demo.at ? path.steps[demo.at - 1].fen : demo.d.start) : drill ? (drill.msg ? drill.msg.a.plies[0].fen : drillFen) : node ? node.plies[0].fen : fenAt(a, cur.ply);
  const last = path && demo ? (demo.at ? path.steps[demo.at - 1].uci : null) : drill ? (drill.msg ? drill.msg.a.plies[0].uci : drill.ply > 1 ? a.plies[drill.ply - 2].uci : null) : node ? node.plies[0].uci : cur.ply ? a.plies[cur.ply - 1].uci : null;
  const ev = drill ? (drill.msg ? drill.msg.a.plies[0].ev : evAt(a, drill.ply - 1)) : node ? node.plies[0].ev : evAt(a, cur.ply);
  const win = forSide(drill ? (drill.msg ? drill.msg.a.plies[0].win : winAt(a, drill.ply - 1)) : node ? node.plies[0].win : winAt(a, cur.ply), me);
  const nt = useMemo(() => {
    if (!node || !vr) return cur.ply ? note(a, cur.ply, me) : null;
    const p = cur.k ? vr.steps[cur.k - 1].plies[0] : vr.at ? a.plies[vr.at - 1] : null;
    return note(node, 1, me, p ? { uci: p.uci, took: p.san.includes('x') } : null);
  }, [a, cur, me, node]);

  // ---- cosa dice
  const at = (ply: number): Say => {
    const x = note(a, ply, me), p = a.plies[ply - 1], own = moverOf(a, ply - 1) === me, h = own && isSerious(p.cls) ? habitLine(a, g, ply, items.value) : '';
    const text = h ? x.text.filter((t) => !t.startsWith('L\'hai giocata')) : [...x.text], loud = !!h && firstOf(ply);
    if (ply === a.book && a.opening) {
      const mineOp = items.value.filter((i) => i.a.opening?.family === a.opening!.family && i.g.me === me), pts = mineOp.reduce((s, i) => s + (i.g.outcome === 'win' ? 1 : i.g.outcome === 'draw' ? 0.5 : 0), 0);
      if (mineOp.length >= 3) text.splice(1, 9, `L’hai giocata ${mineOp.length} volte ${me === 'w' ? 'col Bianco' : 'col Nero'}, raccogliendo il ${Math.round((pts / mineOp.length) * 100)}% dei punti.`);
      const pl = planFor(a.opening.family, me);
      if (pl) text.push(pl);
    }
    return { id: `m${ply}`, cls: p.cls, head: headline(a, ply), text, key: keys.includes(ply), shapes: x.shapes, habit: h, loud,
      scene: p.san.endsWith('#') ? (own ? 'win' : 'why') : own && ['brilliant', 'great'].includes(p.cls) ? 'praise' : h.includes('abitudine') && loud ? 'habit' : 'why' };
  };
  /** Ottone interviene una volta sola per ogni abitudine, sennò diventa una predica. */
  const firstOf = (ply: number) => { const t = a.plies[ply - 1].tags[0]; return a.plies.findIndex((p, i) => moverOf(a, i) === me && isSerious(p.cls) && p.tags[0] === t) === ply - 1; };
  const wrong = a.plies.flatMap((p, i) => (moverOf(a, i) === me && isSerious(p.cls) && linesAt(a, i)[0] ? [i + 1] : []));
  const close = part === 'end' ? bag(a, g, me, [...fixed.current].filter((x) => wrong.includes(x)).length, wrong.length, ctx) : null;
  const say = ((): Say => {
    if (path && demo) {
      const s = demo.at ? path.steps[demo.at - 1] : null, end = demo.at === path.steps.length;
      return { id: `d${demo.d.label}${demo.d.start}${demo.at}`, cls: null, head: demo.d.label.replace(/^Mostra /, '').replace(/^./, (c) => c.toUpperCase()), key: true, scene: 'line', shapes: s?.shapes ?? [],
        text: [s ? s.text : 'Guarda la scacchiera.', ...(end && path.end ? [path.end] : [])] };
    }
    if (drill) {
      const { q, msg, tips } = drill, hint = tips === 1 ? q.hint : tips > 1 ? q.piece : null;
      return { id: `q${drill.ply}-${drill.tries}-${tips}-${msg ? 1 : 0}`, cls: null, key: true, head: msg ? (msg.ok ? 'Trovata!' : 'Non ancora') : `Mossa ${moveNo(a, drill.ply - 1)}: tocca a te`, text: [msg ? msg.text : hint ? hint.text : q.question],
        scene: msg ? (msg.ok ? (drill.tries === 1 && !tips ? 'wow' : 'yes') : drill.tries > 1 ? 'stuck' : 'no') : hint ? 'hint' : 'stop', shapes: msg ? msg.shapes : hint?.shapes ?? [] };
    }
    if (node && vr && nt) {
      const mv = moverOf(a, vr.at) === me, d = cur.k === 0 && vr.at < n ? forSide(node.plies[0].win, moverOf(a, vr.at)) - forSide(winAt(a, vr.at + 1), moverOf(a, vr.at)) : 0;
      const cmp = cur.k || vr.at >= n ? '' : Math.abs(d) < 3 ? 'Vale quanto quella giocata in partita.' : d > 0 ? `${d > 15 ? 'Molto meglio' : 'Meglio'} di quella che ${mv ? 'hai' : 'ha'} giocato in partita.` : 'Peggio di quella giocata in partita.';
      return { id: `v${vr.id}-${cur.k}`, cls: nt.cls, head: headline(node, 1), text: [...(cmp ? [cmp] : []), ...nt.text].slice(0, 4), key: true, scene: 'why', shapes: nt.shapes };
    }
    if (close) return { id: 'end', cls: null, head: close.tag ? HABIT[close.tag].ask : 'Partita pulita', text: [close.tag ? 'È la domanda da farti prima di ogni mossa, nella prossima partita.' : 'Nessun errore grave su cui fermarsi. Così si sale.'], key: true, scene: 'end', shapes: [] };
    if (part === 'home' || !cur.ply) return { id: 'home' + me, cls: null, head: '', text: [...opening.hello, ...opening.tale.lines.filter((l) => !l.includes('teoria fino')), ...opening.tale.lines].slice(0, 3), key: true, scene: g.outcome === 'loss' ? 'loss' : g.outcome === 'win' ? 'win' : 'open', shapes: [] };
    return at(cur.ply);
  })();
  const lineOf = (s: Say): Line => {
    const k = s.id + cast.value, hit = memo.current.get(k);
    if (hit) return hit;
    const l = cue(s.scene, [s.head && !/[.!?]$/.test(s.head) ? s.head + '.' : s.head, ...s.text, s.loud ? s.habit : ''].filter(Boolean).join(' '));
    memo.current.set(k, l);
    return l;
  };
  const spoken = lineOf(say), base = [s0(say.head), ...say.text, say.loud ? say.habit : ''].filter(Boolean).join(' '), aside = spoken.text.length > base.length ? spoken.text.slice(0, spoken.text.length - base.length).trim() : '';
  const wants = voice.value === 'on' && (talk.value === 'all' || say.key), live = !moving && !asked && !sheet && !(tab === 'lab' && !demo && !node);

  useEffect(rouse, [voice.value]);
  const armed = neural.value.s === 'ready';
  useEffect(() => { hold.value = armed && part === 'walk'; return () => { hold.value = false; }; }, [armed, part]);
  useEffect(() => {
    if (!live) return;
    const auto = playing || demo?.auto;
    const c = new AbortController(), t = setTimeout(async () => {
      if (wants && (awake.current || navigator.userActivation?.hasBeenActive)) {
        const more = part === 'home' ? keys.slice(0, 1).map(at) : drill || demo || node || part === 'end' ? [] : [cur.ply + 1, keys.find((k) => k > cur.ply) ?? 0].filter((p) => p > 0 && p <= n).map(at).filter((s) => talk.value === 'all' || s.key);
        prepare([spoken, ...more.map(lineOf)]);
        await utter(spoken, c.signal);
      } else if (auto) await new Promise((ok) => setTimeout(ok, say.key ? 700 + base.length * 30 : 650));
      if (c.signal.aborted) return;
      if (demo?.auto && path) { if (demo.at < path.steps.length) stepDemo(demo.at + 1, true); }
      else if (playing) forward(true);
    }, demo && !demo.at ? 60 : 260);
    return () => (clearTimeout(t), c.abort());
  }, [say.id, live, wants, playing, demo?.auto, cast.value, armed]);
  useEffect(() => () => (trip.current?.abort(), hush()), []);

  // ---- muoversi
  const still = () => (trip.current?.abort(), setMoving(false), setDemo(null), setDrill(null), setAsked(false), setSpot([]), chat.stop(), (awake.current = true));
  const to = (c: Cur, auto = false) => {
    if (!auto) (still(), setPlaying(false), unlock());
    if (c.v === null && c.ply === cur.ply + 1) knockSan(a.plies[c.ply - 1].san);
    setCur(c);
    setPart(c.ply || c.v !== null ? 'walk' : 'home');
  };
  const main = (p: number, auto = false) => to({ ply: Math.max(0, Math.min(n, p)), v: null, k: 0 }, auto);
  const forward = (auto = false) => {
    if (vr) { if (cur.k + 1 < vr.steps.length) (knockSan(vr.steps[cur.k + 1].plies[0].san), to({ ...cur, k: cur.k + 1 }, auto)); else setPlaying(false); return; }
    if (cur.ply < n) main(cur.ply + 1, auto);
    else if (auto) (setPlaying(false), setPart('end'));
  };
  const stepDemo = (k: number, auto: boolean) => {
    if (!path || !demo) return;
    const q = Math.max(0, Math.min(path.steps.length, k));
    if (q === demo.at + 1) knockSan(path.steps[q - 1].san);
    setDemo({ ...demo, at: q, auto });
  };
  const step = (d: number) => {
    if (demo) return stepDemo(demo.at + d, false);
    if (drill) return drill.msg && !drill.msg.ok ? setDrill({ ...drill, msg: null }) : main(d < 0 ? drill.ply - 1 : drill.ply);
    if (part === 'end') return d < 0 ? main(n) : undefined;
    if (vr) return d > 0 ? forward() : cur.k ? to({ ...cur, k: cur.k - 1 }) : main(vr.at);
    main(cur.ply + d);
  };
  /** Scorre veloce fino a una mossa, come si sfoglia un libro. */
  const travel = async (from: number, target: number) => {
    const c = (trip.current = new AbortController()), gap = target - from, ms = gap > 24 ? 90 : gap > 10 ? 150 : 260;
    setMoving(true);
    for (let p = from + 1; p <= target; p++) {
      if (gap <= 24 || target - p < 6) knockSan(a.plies[p - 1].san);
      setCur({ ply: p, v: null, k: 0 });
      if (p < target) await new Promise((ok) => setTimeout(ok, ms));
      if (c.signal.aborted) return false;
    }
    setMoving(false);
    return true;
  };
  const next = async () => {
    const here = drill ? drill.ply : vr ? vr.at : cur.ply, k = keys.find((x) => x > here);
    still();
    unlock();
    setPlaying(false);
    setTab('coach');
    setPart('walk');
    if (vr || drill) setCur({ ply: here, v: null, k: 0 });
    if (!k) { if (await travel(here, n)) setPart('end'); return; }
    const test = askFirst.value === 'on' && wrong.includes(k) && !fixed.current.has(k);
    if (!(await travel(here, test ? k - 1 : k))) return;
    if (test) retry(k);
  };
  const play = () => { if (playing) return setPlaying(false); still(); unlock(); setTab('coach'); if (part === 'end' || cur.ply >= n) setCur({ ply: 0, v: null, k: 0 }); setPart('walk'); setPlaying(true); };

  // ---- provare
  const probe = (f: string, uci: string) => analyze({ id: 'prova', pgn: `[FEN "${f}"]\n1. ${sanOf(f, uci)}` }, getLive(), { quality: 'normal' });
  /** Aggiunge una mossa alla prova in corso, o ne comincia una nuova. */
  const extend = async (vs: Var[], c: Cur, uci: string): Promise<{ vs: Var[]; c: Cur }> => {
    const v = c.v === null ? null : vs.find((x) => x.id === c.v)!;
    if (!v) {
      const old = vs.find((x) => x.at === c.ply && x.steps[0].plies[0].uci === uci);
      if (old) return { vs, c: { ply: old.at, v: old.id, k: 0 } };
      const s = await probe(fenAt(a, c.ply), uci), id = Date.now();
      return { vs: [...vs, { id, at: c.ply, steps: [s] }], c: { ply: c.ply, v: id, k: 0 } };
    }
    if (v.steps[c.k + 1]?.plies[0].uci === uci) return { vs, c: { ...c, k: c.k + 1 } };
    const s = await probe(v.steps[c.k].plies[0].fen, uci);
    if (c.k === v.steps.length - 1) return { vs: vs.map((x) => (x === v ? { ...v, steps: [...v.steps, s] } : x)), c: { ...c, k: c.k + 1 } };
    const id = Date.now();
    return { vs: [...vs, { id, at: v.at, steps: [...v.steps.slice(0, c.k + 1), s] }], c: { ply: v.at, v: id, k: c.k + 1 } };
  };
  const tryMove = async (uci: string) => {
    if (busy) return;
    if (drill) return attempt(uci);
    if (demo && path) return adopt(uci);
    if (!vr && a.plies[cur.ply]?.uci === uci) return main(cur.ply + 1);
    still();
    unlock();
    setPlaying(false);
    knockSan(sanOf(fen, uci));
    setBusy(true);
    try {
      let r = await extend(vars, cur, uci);
      keep(r.vs), setCur(r.c), setPart('walk');
      const s = r.vs.find((v) => v.id === r.c.v)!.steps[r.c.k].plies[0], ans = s.lines[0]?.pv[0];
      if (reply.value === 'on' && ans) {
        await new Promise((ok) => setTimeout(ok, 350));
        knockSan(sanOf(s.fen, ans));
        r = await extend(r.vs, r.c, ans);
        keep(r.vs), setCur(r.c);
      }
    } finally { setBusy(false); }
  };
  /** Muovere durante una dimostrazione: la sequenza vista diventa una prova tua, e continui da lì. */
  const adopt = async (uci?: string) => {
    if (!demo || !path) return;
    const at0 = demo.d.start === fenAt(a, cur.ply) ? cur.ply : cur.ply - 1, seen = path.steps.slice(0, demo.at).map((s) => s.uci);
    if (vr) return (still(), setCur(cur));
    still();
    setBusy(true);
    try {
      let r: { vs: Var[]; c: Cur } = { vs: vars, c: { ply: at0, v: null, k: 0 } };
      for (const u of [...seen, ...(uci ? [uci] : [])]) r = await extend(r.vs, r.c, u);
      keep(r.vs), setCur(r.c);
    } finally { setBusy(false); }
  };
  const drop = () => {
    if (!vr) return;
    const cut = vr.steps.slice(0, cur.k);
    still();
    keep(cut.length ? vars.map((v) => (v === vr ? { ...vr, steps: cut } : v)) : vars.filter((v) => v !== vr));
    setCur(cut.length ? { ...cur, k: cur.k - 1 } : { ply: vr.at, v: null, k: 0 });
  };
  const retry = (ply: number) => { still(); unlock(); setPlaying(false); setTab('coach'); setCur({ ply, v: null, k: 0 }); setDrill({ ply, q: quiz(a, ply, me, phrase), tries: 0, tips: 0, msg: null, busy: false }); };
  const attempt = async (uci: string) => {
    if (!drill || drill.busy || drill.msg) return;
    const tries = drill.tries + 1;
    knockSan(sanOf(drillFen, uci));
    setDrill({ ...drill, busy: true });
    const t = await probe(drillFen, uci), r = react(a, drill.ply, me, uci, t, tries, phrase);
    knock(r.ok ? 'good' : 'bad');
    if (r.ok) (fixed.current.add(drill.ply), grade(`${g.id}-${drill.ply}`, tries === 1 && !drill.tips));
    else if (tries === 1) grade(`${g.id}-${drill.ply}`, false);
    setDrill({ ...drill, tries, busy: false, msg: { text: r.text, shapes: r.shapes, ok: r.ok, a: t } });
  };
  const show = (d: Demo) => { const c = cur; still(); setPlaying(false); unlock(); setCur(c); setDemo({ d, at: 0, auto: true }); };
  const solution = () => { if (!drill) return; const d = note(a, drill.ply, me).demos.find((x) => x.tone === 'good') ?? { label: 'Mostra la migliore', start: drillFen, ucis: linesAt(a, drill.ply - 1)[0].pv.slice(0, 3), tone: 'good' as const }; show(d); };

  const chat = useChat(() => ({ fen, me, a: node || drill ? null : a, ply: cur.ply, g, quiz: drill && !drill.msg ? drill.q.hint.text : null }), { show: setSpot, line: (s, ucis) => show({ label: 'Mostra la linea', start: s, ucis, tone: 'good' }) });
  const ask = (q: string) => { trip.current?.abort(); setPlaying(false); setMoving(false); setAsked(true); setTab('coach'); chat.ask(q); };

  useEffect(() => { if (start && start !== cur.ply) main(start); }, [start]);
  useEffect(() => { if (!inClaude) history.replaceState(null, '', `#/partita/${g.id}${cur.ply && part === 'walk' ? '/' + cur.ply : ''}`); }, [cur.ply, part]);
  useKeys({ ArrowLeft: () => step(-1), ArrowRight: () => step(1), ArrowDown: next, Enter: next, ArrowUp: () => main([...keys].reverse().find((k) => k < cur.ply) ?? 0), Home: () => main(0), End: () => main(n), ' ': play, f: () => setFlip(!flip), Escape: () => (sheet ? setSheet(false) : vr ? main(vr.at) : still()) }, [cur, demo, drill, part, playing, vars, flip, sheet, busy, keys]);

  // ---- cosa si disegna
  const best = useLines(fen, tab === 'lab');
  const B = parseBoard(fen);
  let shapes: Shape[] = arrows.value === 'on' && !moving ? say.shapes : [];
  if (tab === 'lab' && !demo) shapes = best.lines[0] && arrows.value === 'on' ? [{ from: sqIdx(best.lines[0].pv[0].slice(0, 2)), to: sqIdx(best.lines[0].pv[0].slice(2, 4)), kind: 'info' }] : [];
  const marks: Record<number, string> = {};
  let lensText = LENS.find((l) => l[0] === lens)?.[2] ?? '';
  if (tab === 'lab' && lens === 'danger') {
    const us = hanging(B, me, 1), them = hanging(B, other(me), 1);
    us.forEach((h) => (marks[h.sq] = 'risk')), them.forEach((h) => (marks[h.sq] = 'prey'));
    shapes = [...us.map((h) => ({ from: h.by, to: h.sq, kind: 'bad' as const })), ...them.map((h) => ({ from: h.by, to: h.sq, kind: 'good' as const }))];
    if (!us.length && !them.length) lensText = 'Nessun pezzo in pericolo in questa posizione.';
  }
  if (tab === 'lab' && lens === 'lines') {
    const prev = node ? node.start : fenAt(a, cur.ply - 1), op = last && !demo ? openedLines(parseBoard(prev), B, sqIdx(last.slice(0, 2))) : [];
    shapes = op.map((x) => ({ from: x.slider, to: x.target, kind: (B[x.slider] === B[x.slider].toUpperCase()) === (me === 'w') ? ('good' as const) : ('bad' as const) }));
    if (!op.length) lensText = 'L’ultima mossa non ha aperto linee verso pezzi avversari.';
  }
  if (spot.length) shapes = spot;
  const cls = demo || (drill && !drill.msg) || !last ? null : drill ? (drill.msg!.ok ? 'best' : drill.msg!.a.plies[0].cls) : part === 'home' ? null : nt?.cls ?? null;
  const badge = cls && last && cls !== 'forced' ? { sq: sqIdx(last.slice(2, 4)), mark: CLS[cls].mark, cls } : null;

  const own = cur.ply > 0 && moverOf(a, cur.ply - 1) === me, again = part === 'walk' && !vr && !demo && !drill && wrong.includes(cur.ply);
  const score = accOf(a.plies, moverOf(a, 0), me, fixed.current);
  const home = part === 'home' && !vr && !demo && !drill, ending = part === 'end' && !vr && !demo && !drill;
  const nextGame = (() => { const xs = mine.value, i = xs.findIndex((x) => x.id === g.id); return i >= 0 ? xs[i + 1] : undefined; })();
  const by = spoken.by;

  return (
    <div class={'review' + (home ? ' at-home' : '')}>
      <section class="stage">
        <Player g={g} a={a} c={other(view)} ply={cur.ply} fen={fen} />
        <div class="boardrow">
          <div class="evalbar" role="img" aria-label={`Valutazione ${evText(ev)}`} title="Chi sta meglio secondo il motore"><i style={{ height: (view === me ? win : 100 - win) + '%' }} class={view === me ? 'us' : 'them'} /><span class={(win >= 50) === (view === me) ? 'low' : 'high'}>{evText(ev).replace(/^[+−]/, '')}</span></div>
          <Board fen={fen} view={view} last={last} shapes={shapes} marks={marks} heat={tab === 'lab' && lens === 'control' ? control(B) : null} badge={badge} tint={cls} canMove={drill ? (drill.msg || drill.busy ? null : me) : busy ? null : 'both'} onMove={tryMove} label={say.head || 'Scacchiera'} />
        </div>
        <Player g={g} a={a} c={view} ply={cur.ply} fen={fen} />
      </section>

      <section class="panel">
        <header class="bar">
          <button class="round" aria-label="Torna alle partite" onClick={() => go('partite')}><Icon n="prev" /></button>
          <div class="title"><strong>{g.me ? `Contro ${foeName(g)}` : versus(g)}</strong><small><Res g={g} /> {day(g.end)}{refining && ', sto affinando…'}</small></div>
          <button class="round" aria-label={voice.value === 'on' ? 'Spegni la voce' : 'Accendi la voce'} aria-pressed={voice.value === 'on'} onClick={() => ((voice.value = voice.value === 'on' ? 'off' : 'on'), hush())}><Icon n={voice.value === 'on' ? 'sound' : 'mute'} /></button>
          <button class="round" aria-label="Impostazioni della revisione" onClick={() => setSheet(true)}><Icon n="gear" /></button>
        </header>
        {!home && !ending && <div class="tabs" role="tablist"><button role="tab" aria-selected={tab === 'coach'} onClick={() => setTab('coach')}>Revisione</button><button role="tab" aria-selected={tab === 'lab'} onClick={() => (setTab('lab'), setPlaying(false), setDemo(null), setDrill(null), chat.stop(), setAsked(false))}>Analisi</button></div>}

        {(tab === 'coach' || home || ending) && (
          <div class={'coachbox' + (ending ? ' wide' : '')}>
            <div class="face"><Avatar who={by} /><small>{CAST[by].name}</small></div>
            <div class="bubble" aria-live="polite">
              {asked ? (
                <>{chat.log.slice(-2).map((b, i) => <p key={i} class={b.who}>{b.who === 'coach' ? <Rich t={b.text} spot={setSpot} /> : b.text}{b.more && <Handoff b={b} />}</p>)}{chat.busy && chat.log[chat.log.length - 1]?.who === 'you' && <p class="coach">Ci penso…</p>}</>
              ) : busy ? <p class="soft">Ci penso…</p> : (
                <>
                  {say.head && <h2>{say.cls && <Mark c={say.cls} />}<span>{say.head}</span>{!drill && !demo && !ending && <b class={'ev ' + (win >= 55 ? 'up' : win <= 45 ? 'dn' : '')} title="Valutazione del motore: più è sopra lo zero, meglio sta il Bianco">{evText(ev)}</b>}</h2>}
                  {aside && <p class="aside">{aside}</p>}
                  <div class="words">{say.text.map((t) => <p key={t}><Rich t={t} spot={setSpot} /></p>)}{say.habit && <p class="habit">{say.habit}</p>}</div>
                </>
              )}
            </div>
            <div class="acts">
              {asked ? <button class="btn" onClick={() => (chat.stop(), setAsked(false), setSpot([]))}>Torna alla mossa</button>
                : demo && path ? <><button class="btn" disabled={!demo.at} onClick={() => stepDemo(demo.at - 1, false)}>Indietro</button><button class="btn" disabled={demo.at >= path.steps.length} onClick={() => stepDemo(demo.at + 1, false)}>Avanti</button>{demo.at > 0 && !vr && <button class="btn" onClick={() => adopt()}>Continuo io da qui</button>}<button class="btn end" onClick={() => setDemo(null)}>Chiudi</button></>
                : drill ? (drill.msg?.ok ? null : <>{drill.msg ? <button class="btn main" onClick={() => setDrill({ ...drill, msg: null })}><Icon n="retry" />Riprova</button> : drill.tips < 2 && <button class="btn" disabled={drill.busy} onClick={() => setDrill({ ...drill, tips: drill.tips + 1 })}><Icon n="bulb" />{drill.tips ? 'Che pezzo?' : 'Un indizio'}</button>}<button class="btn" disabled={drill.busy} onClick={solution}>Mostramela</button></>)
                : vr && node ? <>{node.plies[0].lines[0] && <button class="btn" disabled={busy} onClick={() => tryMove(node.plies[0].lines[0].pv[0])}>Rispondi per {fen.split(' ')[1] === me ? 'me' : 'lui'}</button>}<button class="btn" disabled={busy} onClick={drop}><Icon n="undo" />Annulla</button><button class="btn end" onClick={() => main(vr.at)}>Torna alla partita</button></>
                : home ? (!g.me ? <><span>Da che parte stavi?</span>{(['w', 'b'] as Color[]).map((c) => <button key={c} class={'btn' + (me === c ? ' on' : '')} onClick={() => setMe(c)}>{c === 'w' ? 'Bianco' : 'Nero'}</button>)}</> : null)
                : ending ? null
                : <>{again && <button class={'btn' + (fixed.current.has(cur.ply) ? '' : ' try')} onClick={() => retry(cur.ply)}><Icon n="retry" />{fixed.current.has(cur.ply) ? 'Rifallo' : 'Riprova'}</button>}{nt?.demos.slice(0, own ? 2 : 1).map((d) => <button key={d.label} class={'btn tone-' + d.tone} onClick={() => show(d)}><Icon n="play" />{d.label.replace(/^Mostra /, '').replace(/^./, (x) => x.toUpperCase())}</button>)}</>}
            </div>
          </div>
        )}

        {home ? (
          <div class="scroll">
            {voice.value === 'on' && !canTalk() && <div class="offer"><Voices /></div>}
            <River a={a} me={me} at={0} onPick={(p) => main(p)} tall />
            <Report g={g} a={a} me={me} jump={(p) => main(p)} />
          </div>
        ) : ending && close ? (
          <div class="scroll finale">
            <ul class="bag">{close.lines.map((l) => <li key={l.text} class={l.k}><i /><Rich t={l.text} spot={setSpot} /></li>)}</ul>
            {fixed.current.size > 0 && <p class="score">Precisione <s>{a.acc[me].toFixed(1).replace('.', ',')}</s> <b>{score.toFixed(1).replace('.', ',')}</b><small>con gli errori che hai corretto</small></p>}
            <River a={a} me={me} at={0} onPick={(p) => main(p)} tall />
            <div class="stack">
              {wrong.some((w) => !fixed.current.has(w)) && <button class="btn" onClick={() => retry(wrong.find((w) => !fixed.current.has(w))!)}><Icon n="retry" />Riprova gli errori rimasti</button>}
              {close.tag && <button class="btn" onClick={() => (assign(close.tag!), go('allenamento/errori/' + close.tag))}><Icon n="bulb" />Allena: {HABIT[close.tag].name.toLowerCase()}</button>}
              {opening.tale.lesson && <button class="btn" onClick={() => go(`gioca/${g.id}/${opening.tale.lesson!.ply - 1}/${me}`)}><Icon n="sword" />Rigioca dall’errore più grave</button>}
              {nextGame && <button class="btn" onClick={() => go('partita/' + nextGame.id)}><Icon n="prev" />Partita precedente: {foeName(nextGame)}</button>}
            </div>
          </div>
        ) : tab === 'lab' ? (
          <div class="lab">
            <Engine fen={fen} me={me} lines={best.lines} depth={best.depth} play={tryMove} spot={setSpot} />
            <div class="chips"><button class={reply.value === 'on' ? 'on' : ''} aria-pressed={reply.value === 'on'} onClick={() => (reply.value = reply.value === 'on' ? 'off' : 'on')}>Rispondi alle mie prove</button>{LENS.map(([k, name]) => <button key={k} class={lens === k ? 'on' : ''} aria-pressed={lens === k} onClick={() => setLens(lens === k ? 'off' : k)}>{name}</button>)}</div>
            {lens !== 'off' && <p class="soft">{lensText}</p>}
            <Mine fen={fen} me={me} play={tryMove} />
            <div class="row tools">
              <button class="link" onClick={() => go(`gioca/${g.id}/${cur.ply}/${me}`)}>Rigioca da qui</button>
              <button class="link" onClick={() => copy(fen, 'Posizione copiata')}>Copia la posizione</button>
              <button class="link" onClick={() => copy(annotated(a, g, me), 'PGN commentato copiato')}>Copia il PGN commentato</button>
              {g.url && <a class="link" href={g.url} target="_blank" rel="noreferrer">Apri su chess.com</a>}
            </div>
          </div>
        ) : null}
        {!home && !ending && <Moves a={a} cur={cur} vars={vars} go={(c) => to(c)} />}
        {!home && !ending && <River a={a} me={me} at={cur.ply} onPick={(p) => main(p)} />}
        {!home && !ending && tab === 'coach' && <ChatBar chat={chat} onSend={ask} tips={[]} />}
        <footer class="nav">
          {home || ending ? <button class="btn main big" onClick={home ? next : () => (main(0), setPart('home'))}>{home ? 'Comincia la revisione' : 'Torna al riepilogo'}</button> : <>
            <button aria-label="Inizio" onClick={() => main(0)}><Icon n="first" /></button>
            <button aria-label="Indietro" onClick={() => step(-1)}><Icon n="prev" /></button>
            <button aria-label={playing ? 'Ferma' : 'Riproduci'} aria-pressed={playing} onClick={play}><Icon n={playing ? 'stop' : 'play'} /></button>
            <button aria-label="Avanti" onClick={() => step(1)}><Icon n="next" /></button>
            <button class="turn" aria-label="Gira la scacchiera" onClick={() => setFlip(!flip)}><Icon n="flip" /></button>
            <button class="btn main" onClick={next}>{keys.some((k) => k > (drill ? drill.ply : cur.ply)) ? <><span class="long">Prossimo momento</span><span class="short">Avanti</span></> : 'Concludi'}</button>
          </>}
        </footer>
        {sheet && <Settings close={() => setSheet(false)} />}
      </section>
    </div>
  );
}
const s0 = (h: string) => (h && !/[.!?]$/.test(h) ? h + '.' : h);
const copy = (t: string, ok: string) => navigator.clipboard.writeText(t).then(() => toast(ok), () => toast('Il browser non permette di copiare', true));
