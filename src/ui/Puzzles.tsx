// Problemi: percorso con punteggio, problema del giorno, raffiche, temi. E i problemi più utili: i tuoi errori.
import { Chess } from 'chess.js';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { sqIdx, type Color } from '../core/board';
import { eyePositions } from '../core/coach';
import { localDay } from '../core/progress';
import { chesscomDay, letterOf, ofDay, pick, puzzles, rate, rushRating, solver, THEMES, themesOf, type Puzzle } from '../core/puzzles';
import { itSan, walk, type Shape } from '../core/words';
import { inClaude } from '../platform';
import { cards, club, days, drillsNow, dueNow, eyeRuns, go, items, mark, pzRating, seen, type Rush } from '../store';
import { knock, knockSan } from './audio';
import { Board } from './Board';
import { clockText, Icon, Medal, Ring } from './bits';

export const playOn = (fen: string, u: string) => { const c = new Chess(fen), m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] ?? 'q' }); return { fen: c.fen(), san: m.san, mate: c.isCheckmate() }; };
type St = 'intro' | 'go' | 'reply' | 'bad' | 'ok';
/** Un problema giocato mossa per mossa: l'avversario muove, tu rispondi. */
export function useSolve(p: Puzzle | null, end: (ok: boolean) => void, quick = false) {
  const [st, setSt] = useState<{ k: number; fen: string; last: string | null; s: St; miss: string | null }>({ k: 0, fen: p?.fen ?? '', last: null, s: 'intro', miss: null });
  const told = useRef(false), me: Color = p ? (p.moves[0] ? solver(p) : (p.fen.split(' ')[1] as Color)) : 'w', alive = useRef(0);
  const tell = (ok: boolean) => { if (!told.current) ((told.current = true), end(ok)); };
  useEffect(() => {
    if (!p) return;
    const my = ++alive.current;
    told.current = false;
    if (!p.moves[0]) return setSt({ k: 1, fen: p.fen, last: null, s: 'go', miss: null });
    setSt({ k: 0, fen: p.fen, last: null, s: 'intro', miss: null });
    const t = setTimeout(() => { if (my !== alive.current) return; const r = playOn(p.fen, p.moves[0]); knockSan(r.san); setSt({ k: 1, fen: r.fen, last: p.moves[0], s: 'go', miss: null }); }, quick ? 260 : 650);
    return () => clearTimeout(t);
  }, [p]);
  const move = (uci: string) => {
    if (!p || st.s !== 'go') return;
    const want = p.moves[st.k], r = playOn(st.fen, uci), my = alive.current, right = uci === want || r.mate || (uci.slice(0, 4) === want.slice(0, 4) && (want[4] ?? 'q') === (uci[4] ?? 'q'));
    knockSan(r.san);
    if (!right) {
      knock('bad');
      setSt({ ...st, fen: r.fen, last: uci, s: 'bad', miss: uci });
      return tell(false);
    }
    if (r.mate || st.k + 1 >= p.moves.length) { setSt({ k: st.k + 1, fen: r.fen, last: uci, s: 'ok', miss: null }); knock('good'); return tell(true); }
    setSt({ k: st.k + 1, fen: r.fen, last: uci, s: 'reply', miss: null });
    setTimeout(() => { if (my !== alive.current) return; const q = playOn(r.fen, p.moves[st.k + 1]); knockSan(q.san); setSt({ k: st.k + 2, fen: q.fen, last: p.moves[st.k + 1], s: 'go', miss: null }); }, quick ? 220 : 480);
  };
  const again = () => {
    if (!p) return;
    let f = p.fen;
    for (const u of p.moves.slice(0, st.k)) if (u) f = playOn(f, u).fen;
    setSt({ ...st, fen: f, last: p.moves[st.k - 1] || null, s: 'go', miss: null });
  };
  return { ...st, me, move, again, want: p?.moves[st.k] ?? '', giveUp: () => tell(false) };
}
const right = (c: Color) => (c === 'w' ? 'Muove il Bianco' : 'Muove il Nero');
const Exit = () => <button class="btn" onClick={() => go('problemi')}>Esci</button>;

/** La soluzione raccontata, da scorrere avanti e indietro. */
export function useTale(p: Puzzle | null, me: Color, on: boolean) {
  const w = useMemo(() => {
    if (!p || !on) return null;
    const start = p.moves[0] ? playOn(p.fen, p.moves[0]).fen : p.fen;
    return { start, ...walk({ label: '', start, ucis: p.moves.slice(1), tone: 'good' }, me) };
  }, [p, on, me]);
  const [at, setAt] = useState(-1);
  useEffect(() => setAt(-1), [p, on]);
  return { w, at, setAt, fen: !w || at < 0 ? null : at ? w.steps[at - 1].fen : w.start, last: !w || at < 1 ? null : w.steps[at - 1].uci, shapes: !w || at < 1 ? [] : w.steps[at - 1].shapes };
}
export function Tale({ t }: { t: ReturnType<typeof useTale> }) {
  if (!t.w) return null;
  return <ol class="tale">{t.w.steps.map((s, i) => <li key={i} class={i + 1 === t.at ? 'on' : ''}><button onClick={() => t.setAt(i + 1)}>{s.text}</button></li>)}</ol>;
}

export function Puzzles({ sub, arg }: { sub?: string; arg?: string }) {
  if (sub === 'percorso') return <Path key="p" />;
  if (sub === 'tema') return <Path key={arg} theme={arg} />;
  if (sub === 'giorno') return <Daily />;
  if (sub === 'raffica') return <RushRun key={arg} kind={(arg as Rush) || '3'} />;
  return <Hub />;
}

const RUSH: [Rush, string, string][] = [['3', '3 minuti', 'Veloce'], ['5', '5 minuti', 'Con più respiro'], ['viva', 'Sopravvivenza', 'Senza tempo, tre errori e basta']];
export function useDaily() {
  const day = localDay(), [p, setP] = useState<Puzzle>(() => ofDay(day)), [live, setLive] = useState(false);
  useEffect(() => { if (inClaude || !navigator.onLine) return; let ok = true; chesscomDay().then((x) => ok && x && (setP(x), setLive(true))); return () => { ok = false; }; }, []);
  return { p, live, day, done: club.value.pz.day[day] };
}
function Hub() {
  const z = club.value.pz, d = useDaily(), due = dueNow.value.length, all = drillsNow.value, learned = all.filter((x) => (cards.value.get(x.id)?.box ?? 0) >= 3).length, eye = eyeRuns.value, last = eye[eye.length - 1];
  const df = d.p.moves[0] ? playOn(d.p.fen, d.p.moves[0]) : { fen: d.p.fen }, dm: Color = df.fen.split(' ')[1] as Color;
  const weak = THEMES.map((t) => ({ t, s: z.th[letterOf(t.key)] })).filter((x) => x.s && x.s[1] >= 4).sort((a, b) => a.s![0] / a.s![1] - b.s![0] / b.s![1])[0];
  return (
    <div class="page">
      <header class="head"><h1>Problemi</h1><p class="lead">Una posizione, una mossa giusta. Dieci minuti al giorno valgono più di dieci partite in fretta.</p></header>
      <div class="trio-cards">
        <section class="card feature">
          <div><small>Il tuo percorso</small><p class="figure">{pzRating.value}</p><p class="soft">{z.n ? `${z.ok} risolti su ${z.n}${z.run > 2 ? `, ${z.run} di fila` : ''}` : 'Si parte dal tuo livello su chess.com. Sale e scende con te.'}</p></div>
          {z.line.length > 2 && <Spark v={z.line.slice(-60)} />}
          <button class="btn main wide" onClick={() => go('problemi/percorso')}>{z.n ? 'Continua' : 'Comincia'}</button>
        </section>
        <section class="card daily">
          <button class="thumb" aria-label="Apri il problema del giorno" onClick={() => go('problemi/giorno')}><Board small fen={df.fen} view={dm} /></button>
          <div><small>{d.live ? 'Problema del giorno di chess.com' : 'Problema del giorno'}</small><h2>{d.p.name && d.live ? d.p.name : right(dm)}</h2>
            <p class="soft">{d.done === undefined ? (days.value ? `Sei a ${days.value} ${days.value === 1 ? 'giorno' : 'giorni'} di fila.` : 'Comincia una serie di giorni.') : d.done ? 'Risolto. Domani ne arriva un altro.' : 'Provato. Domani ne arriva un altro.'}</p>
            <button class="btn" onClick={() => go('problemi/giorno')}>{d.done === undefined ? 'Risolvi' : 'Rivedi'}</button></div>
        </section>
        <section class="card">
          <small>Raffica</small><h2>Quanti ne risolvi?</h2>
          <div class="rows">{RUSH.map(([k, n, w]) => <button key={k} onClick={() => go('problemi/raffica/' + k)}><Icon n={k === 'viva' ? 'heart' : 'bolt'} /><span><b>{n}</b><small>{w}</small></span><em>{z.rush[k] ?? '–'}</em></button>)}</div>
        </section>
      </div>
      <section class="block">
        <h2>Presi dalle tue partite</h2>
        <div class="pair two-up">
          <article class="card side"><Ring v={all.length ? learned / all.length : 0}>{due}</Ring><div><h3>I tuoi errori</h3><p>{all.length ? <>{due ? `${due} da rigiocare oggi.` : 'Per oggi hai finito.'} {learned} imparati su {all.length}.</> : 'Analizza qualche partita e si riempie da sola.'}</p><button class="btn" disabled={!due} onClick={() => go('allenamento/errori')}>Rigiocali</button></div></article>
          <article class="card side"><Ring v={last ? last.found / Math.max(1, last.total) : 0}>{last ? `${last.found}/${last.total}` : '8'}</Ring><div><h3>Colpo d’occhio</h3><p>Trova tutti i pezzi in pericolo, tuoi e suoi. {last ? `Ultima volta ${last.secs} secondi a posizione.` : 'Otto posizioni, due minuti.'}</p><button class="btn" disabled={eyePositions(items.value).length < 8} onClick={() => go('allenamento/occhio')}>Inizia un giro</button></div></article>
        </div>
      </section>
      <section class="block">
        <h2>Per tema</h2>
        <p class="soft">{weak ? <>Quello che ti riesce meno, per ora: <button class="link" onClick={() => go('problemi/tema/' + weak.t.key)}>{weak.t.name.toLowerCase()}</button>.</> : 'Scegline uno e resta lì finché non lo vedi subito.'}</p>
        {(['Matti', 'Attacco', 'Difesa', 'Finali'] as const).map((g) => (
          <div class="themes" key={g}><h3>{g}</h3><div>{THEMES.filter((t) => t.group === g).map((t) => { const s = z.th[letterOf(t.key)]; return <button key={t.key} title={t.what} onClick={() => go('problemi/tema/' + t.key)}><b>{t.name}</b><small>{s ? `${Math.round((s[0] / s[1]) * 100)}% su ${s[1]}` : t.what}</small></button>; })}</div></div>
        ))}
      </section>
      <p class="soft">{puzzles().length.toLocaleString('it')} problemi scelti dalla raccolta libera di Lichess.</p>
    </div>
  );
}
export const Spark = ({ v }: { v: number[] }) => { const lo = Math.min(...v), hi = Math.max(...v), y = (x: number) => 36 - ((x - lo) / Math.max(1, hi - lo)) * 32; return <svg class="sparkline" viewBox="0 0 200 40" preserveAspectRatio="none" role="img" aria-label={`Da ${v[0]} a ${v[v.length - 1]}`}><polyline points={v.map((x, i) => `${(i / Math.max(1, v.length - 1)) * 200},${y(x)}`).join(' ')} /></svg>; };

/** Registra il risultato: punteggio, temi, serie. Ritorna quanto è cambiato. */
export function record(p: Puzzle, ok: boolean, rated: boolean): number {
  const was = pzRating.value, next = rated && p.rating ? rate(was, club.value.pz.n, p.rating, ok) : was;
  mark((c) => {
    const z = c.pz, th = { ...z.th };
    for (const l of p.themes) th[l] = [(th[l]?.[0] ?? 0) + (ok ? 1 : 0), (th[l]?.[1] ?? 0) + 1];
    const run = ok ? z.run + 1 : 0;
    return { pz: { ...z, r: next, n: z.n + 1, ok: z.ok + (ok ? 1 : 0), seen: [...z.seen.slice(-1800), p.id], line: rated ? [...z.line.slice(-300), next] : z.line, th, run, best: Math.max(z.best, run) } };
  });
  return next - was;
}

const TIPS = ['Guarda prima tutti gli scacchi, poi le prese, poi le minacce.'];
function Path({ theme = '' }: { theme?: string }) {
  const t = THEMES.find((x) => x.key === theme), [p, setP] = useState<Puzzle>(() => pick(pzRating.value - (theme ? 120 : 0), seen.value, theme)), [delta, setDelta] = useState<number | null>(null), [tip, setTip] = useState(0), [show, setShow] = useState(false);
  const used = useRef(false), v = useSolve(p, (ok) => setDelta(record(p, ok && !used.current, !theme)));
  const over = v.s === 'ok' || show, tale = useTale(p, v.me, over);
  const next = () => { used.current = false; setTip(0); setShow(false); setDelta(null); setP(pick(pzRating.value - (theme ? 120 : 0), new Set([...seen.value, p.id]), theme)); };
  const reveal = () => { used.current = true; v.giveUp(); setShow(true); };
  const hintShape: Shape[] = v.s === 'go' && tip > 1 ? [{ sq: sqIdx(v.want.slice(0, 2)), kind: 'good' }] : [];
  const names = themesOf(p).map((x) => x.name.toLowerCase());
  return (
    <div class="desk">
      <section class="stage solo-stage"><Board fen={tale.fen ?? v.fen} view={v.me} last={tale.fen ? tale.last : v.last} shapes={tale.fen ? tale.shapes : hintShape} canMove={v.s === 'go' && !over ? v.me : null} onMove={v.s === 'go' && !over ? v.move : undefined} badge={tale.fen || !v.last ? null : v.s === 'bad' ? { sq: sqIdx(v.last.slice(2, 4)), mark: '×', cls: 'blunder' } : v.s === 'ok' ? { sq: sqIdx(v.last.slice(2, 4)), mark: '✓', cls: 'best' } : null} label="Problema" /></section>
      <section class="panel"><header class="bar"><button class="round" aria-label="Torna ai problemi" onClick={() => go('problemi')}><Icon n="prev" /></button><div class="title"><strong>{t ? t.name : 'Il tuo percorso'}</strong><small>{t ? t.what : `Problema da ${p.rating}`}</small></div>{!t && <span class="pill">{pzRating.value}{delta !== null && <i class={delta >= 0 ? 'up' : 'dn'}>{delta >= 0 ? '+' : '−'}{Math.abs(delta)}</i>}</span>}</header>
        <div class="ask-box">
          <Medal p={v.me === 'w' ? 'K' : 'k'} tone={0} big />
          <div aria-live="polite"><h2>{v.s === 'ok' ? (used.current ? 'Ecco la mossa' : 'Giusto') : show ? 'La soluzione' : v.s === 'bad' ? `${itSan(sanAt(v, p))} non basta` : right(v.me)}</h2>
            <p>{v.s === 'ok' || show ? (names.length ? `Tema: ${names.slice(0, 3).join(', ')}.` : 'Guardala mossa per mossa.') : v.s === 'bad' ? 'C’è di meglio. Rimetti il pezzo e riprova.' : tip === 1 ? (names[0] ? `C’è un’idea di questo tipo: ${names[0]}.` : TIPS[0]) : tip > 1 ? 'Muovi il pezzo cerchiato.' : v.k > 2 ? 'Bene, continua.' : 'Trova la mossa migliore.'}</p></div>
        </div>
        <div class="acts pad">{over ? <button class="btn main" onClick={next}>Prossimo</button> : v.s === 'bad' ? <><button class="btn main" onClick={v.again}><Icon n="retry" />Riprova</button><button class="btn" onClick={reveal}>Soluzione</button></> : <>{tip < 2 && <button class="btn" onClick={() => ((used.current = tip >= 1), setTip(tip + 1))}><Icon n="bulb" />{tip ? 'Che pezzo?' : 'Un indizio'}</button>}<button class="btn" onClick={reveal}>Soluzione</button></>}</div>
        <div class="fill">{over && <Tale t={tale} />}</div>
        {!over && !t && club.value.pz.run > 2 && <p class="pad soft">{club.value.pz.run} di fila senza sbagliare.</p>}
      </section>
    </div>
  );
}
const sanAt = (v: { miss: string | null; k: number }, p: Puzzle) => { try { let f = p.fen; for (const u of p.moves.slice(0, v.k)) if (u) f = playOn(f, u).fen; return v.miss ? playOn(f, v.miss).san : ''; } catch { return ''; } };

function Daily() {
  const d = useDaily(), [p, setP] = useState<Puzzle | null>(null), [show, setShow] = useState(false);
  // un attimo per vedere se arriva quello di chess.com, poi non si cambia più sotto le mani
  useEffect(() => { if (p) return; if (d.live) return setP(d.p); const t = setTimeout(() => setP(d.p), inClaude ? 0 : 900); return () => clearTimeout(t); }, [d.live, d.p]);
  const v = useSolve(p, (ok) => { if (d.done === undefined) mark((c) => ({ pz: { ...c.pz, day: { ...Object.fromEntries(Object.entries(c.pz.day).slice(-60)), [d.day]: ok } } })); });
  const over = v.s === 'ok' || show, tale = useTale(p, v.me, over);
  if (!p) return <div class="loading"><p class="soft">Prendo il problema di oggi</p></div>;
  return (
    <div class="desk">
      <section class="stage solo-stage"><Board fen={tale.fen ?? v.fen} view={v.me} last={tale.fen ? tale.last : v.last} shapes={tale.shapes} canMove={v.s === 'go' && !over ? v.me : null} onMove={v.s === 'go' && !over ? v.move : undefined} label="Problema del giorno" /></section>
      <section class="panel"><header class="bar"><button class="round" aria-label="Torna ai problemi" onClick={() => go('problemi')}><Icon n="prev" /></button><div class="title"><strong>Problema del giorno</strong><small>{new Date().toLocaleDateString('it', { weekday: 'long', day: 'numeric', month: 'long' })}</small></div><span class="pill"><Icon n="sun" />{days.value}</span></header>
        <div class="ask-box"><Medal p={v.me === 'w' ? 'K' : 'k'} tone={3} big /><div aria-live="polite"><h2>{v.s === 'ok' ? 'Risolto' : show ? 'La soluzione' : v.s === 'bad' ? 'Non è questa' : right(v.me)}</h2><p>{over ? 'A domani per il prossimo.' : v.s === 'bad' ? 'Oggi non c’è fretta: rimetti il pezzo e guarda ancora.' : 'Prenditi il tempo che vuoi.'}</p></div></div>
        <div class="acts pad">{over ? <Exit /> : <>{v.s === 'bad' && <button class="btn main" onClick={v.again}><Icon n="retry" />Riprova</button>}<button class="btn" onClick={() => (v.giveUp(), setShow(true))}>Soluzione</button></>}{p.url && <a class="link end" href={p.url} target="_blank" rel="noreferrer">Aprilo su chess.com</a>}</div>
        <div class="fill">{over && <Tale t={tale} />}</div>
      </section>
    </div>
  );
}

function RushRun({ kind }: { kind: Rush }) {
  const [on, setOn] = useState(false), [n, setN] = useState(0), [log, setLog] = useState<{ p: Puzzle; ok: boolean }[]>([]), [end, setEnd] = useState(false), [left, setLeft] = useState(kind === 'viva' ? 0 : +kind * 60000), used = useRef(new Set<string>()), t0 = useRef(0), [k, setK] = useState(0);
  const p = useMemo(() => { if (!on) return null; const x = pick(rushRating(n), new Set([...seen.value, ...used.current])); used.current.add(x.id); return x; }, [on, n, k]);
  const wrong = log.filter((l) => !l.ok).length, good = log.length - wrong, best = club.value.pz.rush[kind] ?? 0, first = useRef(best);
  const v = useSolve(end ? null : p, (ok) => { setLog((l) => [...l, { p: p!, ok }]); setTimeout(() => setN((x) => x + 1), ok ? 260 : 700); }, true);
  useEffect(() => { if (!on || end || kind === 'viva') return; t0.current = Date.now() + left; const t = setInterval(() => { const x = t0.current - Date.now(); setLeft(x); if (x <= 0) setEnd(true); }, 100); return () => clearInterval(t); }, [on, end]);
  useEffect(() => { if (wrong >= 3) { const t = setTimeout(() => setEnd(true), 650); return () => clearTimeout(t); } }, [wrong]);
  useEffect(() => { if (!end) return; mark((c) => { const th = { ...c.pz.th }; log.forEach((l) => { for (const x of l.p.themes) th[x] = [(th[x]?.[0] ?? 0) + (l.ok ? 1 : 0), (th[x]?.[1] ?? 0) + 1]; }); return { pz: { ...c.pz, th, seen: [...c.pz.seen.slice(-1800), ...log.map((l) => l.p.id)], rush: { ...c.pz.rush, [kind]: Math.max(good, c.pz.rush[kind] ?? 0) } } }; }); }, [end]);
  const restart = () => { first.current = club.value.pz.rush[kind] ?? 0; setLog([]); setN(0); setK(k + 1); setEnd(false); setLeft(kind === 'viva' ? 0 : +kind * 60000); setOn(true); };
  const name = RUSH.find((r) => r[0] === kind)![1], [redo, setRedo] = useState<Puzzle | null>(null);
  if (redo) return <Redo p={redo} back={() => setRedo(null)} />;
  const START = '8/8/8/8/8/8/8/8 w - - 0 1';
  return (
    <div class="desk">
      <section class="stage solo-stage"><Board fen={on && p && !end ? v.fen : log.length ? log[log.length - 1].p.fen : START} view={on && !end ? v.me : 'w'} last={on && !end ? v.last : null} canMove={v.s === 'go' && !end ? v.me : null} onMove={v.s === 'go' && !end && on ? v.move : undefined} badge={v.last && !end && (v.s === 'bad' || v.s === 'ok') ? { sq: sqIdx(v.last.slice(2, 4)), mark: v.s === 'ok' ? '✓' : '×', cls: v.s === 'ok' ? 'best' : 'blunder' } : null} label="Raffica" /></section>
      <section class="panel"><header class="bar"><button class="round" aria-label="Torna ai problemi" onClick={() => go('problemi')}><Icon n="prev" /></button><div class="title"><strong>Raffica</strong><small>{name}</small></div>{on && !end && kind !== 'viva' && <span class={'pill time' + (left < 20000 ? ' low' : '')}>{clockText(left)}</span>}</header>
        {!on ? <div class="ask-box col"><h2>Pronto?</h2><p>I problemi partono facili e diventano più difficili. Al terzo errore è finita.{kind !== 'viva' && ` Hai ${kind} minuti.`}</p><p class="soft">Record: {best || 'ancora nessuno'}</p><button class="btn main wide" onClick={() => setOn(true)}>Via</button></div>
          : <><div class="rush"><p class="figure">{good}</p><p>{end ? (good > first.current ? 'Nuovo record' : `Il record resta ${club.value.pz.rush[kind] ?? 0}`) : right(v.me)}</p><div class="lives" aria-label={`${3 - wrong} vite`}>{[0, 1, 2].map((i) => <i key={i} class={i < wrong ? 'lost' : ''}><Icon n="heart" /></i>)}</div></div>
            <div class="fill"><ol class="hits">{log.map((l, i) => <li key={i}><button class={l.ok ? 'ok' : 'no'} disabled={!end} title={end ? 'Riguardalo' : ''} onClick={() => setRedo(l.p)}><Icon n={l.ok ? 'ok' : 'x'} /><small>{l.p.rating}</small></button></li>)}</ol>{end && wrong > 0 && <p class="soft">Tocca quelli sbagliati per rifarli con calma.</p>}</div>
            {end && <div class="acts pad"><button class="btn main" onClick={restart}>Un’altra</button><Exit /></div>}</>}
      </section>
    </div>
  );
}
/** Riguardare un problema della raffica, senza punteggio. */
function Redo({ p, back }: { p: Puzzle; back: () => void }) {
  const [show, setShow] = useState(false), v = useSolve(p, () => {}), over = v.s === 'ok' || show, tale = useTale(p, v.me, over);
  return (
    <div class="desk"><section class="stage solo-stage"><Board fen={tale.fen ?? v.fen} view={v.me} last={tale.fen ? tale.last : v.last} shapes={tale.shapes} canMove={v.s === 'go' && !over ? v.me : null} onMove={v.s === 'go' && !over ? v.move : undefined} label="Problema" /></section>
      <section class="panel"><header class="bar"><button class="round" aria-label="Torna alla raffica" onClick={back}><Icon n="prev" /></button><div class="title"><strong>Con calma</strong><small>Problema da {p.rating}</small></div></header>
        <div class="ask-box col"><h2>{over ? (v.s === 'ok' ? 'Giusto' : 'La soluzione') : v.s === 'bad' ? 'Non è questa' : right(v.me)}</h2></div>
        <div class="acts pad">{v.s === 'bad' && !over && <button class="btn main" onClick={v.again}>Riprova</button>}{!over && <button class="btn" onClick={() => setShow(true)}>Soluzione</button>}<button class="btn end" onClick={back}>Torna ai risultati</button></div><div class="fill">{over && <Tale t={tale} />}</div></section></div>
  );
}
