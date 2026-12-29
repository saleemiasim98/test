// I pezzi della schermata di revisione.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { colorOf, parseBoard, sqIdx, val, type Color } from '../core/board';
import { getWatch, type Line as PV } from '../core/engine';
import { accOf, evAt, fenAt, forSide, moveNo, moverOf, sanOf, winPct, type Analysis, type Cls, type Game, type Phase } from '../core/game';
import { level, ways } from '../core/explore';
import { inWords } from '../core/names';
import { CLS, evText, itSan, type Shape } from '../core/words';
import { arrows, askFirst, items, keysFor, men, rate, reply, sound, talk, voice, wood } from '../store';
import { Avatar, CastPicker, Voices } from './Cast';
import { pieceUrl } from './Board';
import { Bar, Icon, Mark } from './bits';
import { hush } from './audio';

export type Var = { id: number; at: number; steps: Analysis[] };
export type Cur = { ply: number; v: number | null; k: number };

/** Testo con le case vive: ci passi sopra, o le tocchi, e si accendono sulla scacchiera. */
export function Rich({ t, spot }: { t: string; spot: (s: Shape[]) => void }) {
  const at = (x: string): Shape[] => [{ sq: sqIdx(x), kind: 'info' }];
  return <>{t.split(/(\b[a-h][1-8]\b[.,:;?!]?)/).map((x, i) => (i % 2 ? <span key={i} class="nb"><button class="cell" onPointerEnter={() => spot(at(x))} onPointerLeave={(e) => e.pointerType === 'mouse' && spot([])} onClick={() => spot(at(x))}>{x.slice(0, 2)}</button>{x.slice(2)}</span> : x))}</>;
}

/** Il grafico: sopra la metà stai vincendo tu, sotto lui. */
export function River({ a, me, at, onPick, tall }: { a: Analysis; me: Color; at: number; onPick?: (p: number) => void; tall?: boolean }) {
  const wins = [a.first.win, ...a.plies.map((p) => p.win)], n = Math.max(1, wins.length - 1), y = (w: number) => 100 - forSide(w, me);
  const pts = wins.map((w, i) => `${(i / n) * 1000},${y(w)}`).join(' ');
  const marks = a.plies.flatMap((p, i) => (['brilliant', 'great', 'mistake', 'miss', 'blunder'].includes(p.cls) && (moverOf(a, i) === me || p.loss > 20) ? [{ ply: i + 1, cls: p.cls }] : []));
  const [hot, setHot] = useState<number | null>(null);
  const where = (e: PointerEvent) => { const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); return Math.max(0, Math.min(n, Math.round(((e.clientX - r.left) / r.width) * n))); };
  const h = hot ?? 0;
  return (
    <div class={'river' + (tall ? ' tall' : '')} onPointerDown={(e) => onPick?.(where(e))} onPointerMove={(e) => (setHot(where(e)), e.buttons && onPick?.(where(e)))} onPointerLeave={() => setHot(null)}>
      <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
        <polygon class="r-us" points={`0,100 ${pts} 1000,100`} /><line class="r-mid" x1="0" x2="1000" y1="50" y2="50" />
      </svg>
      {marks.map((m) => <i key={m.ply} class={'c-' + m.cls} style={{ left: (m.ply / n) * 100 + '%', top: y(wins[m.ply]) + '%' }} />)}
      {at > 0 && <span class="r-now" style={{ left: (at / n) * 100 + '%' }} />}
      {hot !== null && h > 0 && <em style={{ left: Math.max(12, Math.min(88, (h / n) * 100)) + '%' }}>{moveNo(a, h - 1)}{moverOf(a, h - 1) === 'w' ? '.' : '…'} {itSan(a.plies[h - 1].san)} <b>{evText(evAt(a, h))}</b></em>}
    </div>
  );
}

const START: Record<string, number> = { q: 1, r: 2, b: 2, n: 2, p: 8 };
/** I pezzi presi da un lato, e di quanto è avanti. */
export function Took({ fen, c }: { fen: string; c: Color }) {
  const b = parseBoard(fen), foe = c === 'w' ? 'b' : 'w', count = (k: string, s: string) => b.filter((p) => p && p.toLowerCase() === k && colorOf(p) === s).length;
  const took = Object.keys(START).flatMap((k) => Array(Math.max(0, START[k] - count(k, foe))).fill(k) as string[]);
  const sum = (s: Color) => b.reduce((n, p) => n + (p && p.toLowerCase() !== 'k' && colorOf(p) === s ? val(p) : 0), 0), lead = sum(c) - sum(foe);
  return <span class="took" aria-label="Pezzi presi">{took.map((k, i) => <img key={i} class={took[i - 1] === k ? 'near' : ''} src={pieceUrl(c === 'w' ? k : k.toUpperCase())} alt="" />)}{lead > 0 && <b>+{lead}</b>}</span>;
}
/** La riga di un giocatore: nome, pezzi presi, tempo. */
export function Player({ g, a, c, ply, fen }: { g: Game; a: Analysis; c: Color; ply: number; fen: string }) {
  let clock = '';
  for (let i = ply - 1; i >= 0 && !clock; i--) if (moverOf(a, i) === c && a.plies[i].clock !== undefined) { const s = Math.floor(a.plies[i].clock!); clock = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
  return (
    <div class="player">
      <span class={'chip ' + c} /><strong>{c === 'w' ? g.white : g.black}</strong><small>{(c === 'w' ? g.wr : g.br) ?? ''}</small>
      <Took fen={fen} c={c} />
      {clock && <time>{clock}</time>}
    </div>
  );
}

const time = (s: number) => (s < 60 ? `${s < 10 ? s.toFixed(s < 1 ? 1 : 0).replace('.', ',') : Math.round(s)}s` : `${Math.floor(s / 60)}m${String(Math.round(s % 60)).padStart(2, '0')}`);
const LOUD: Cls[] = ['brilliant', 'great', 'inaccuracy', 'mistake', 'miss', 'blunder'];
export function Moves({ a, cur, vars, go }: { a: Analysis; cur: Cur; vars: Var[]; go: (c: Cur) => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const e = box.current?.querySelector<HTMLElement>('.on'), b = box.current;
    if (e && b && (e.offsetTop < b.scrollTop + 30 || e.offsetTop > b.scrollTop + b.clientHeight - 60)) b.scrollTop = e.offsetTop - b.clientHeight / 2;
  }, [cur.ply, cur.v, cur.k]);
  const rows: number[][] = [];
  a.plies.forEach((_, i) => (moverOf(a, i) === 'w' || !rows.length ? rows.push([i]) : rows[rows.length - 1].push(i)));
  const Trial = ({ v }: { v: Var }) => (
    <div class="trial">
      {v.steps.map((s, k) => {
        const i = v.at + k, w = s.start.split(' ')[1] === 'w', p = s.plies[0];
        return <button key={k} class={cur.v === v.id && cur.k === k ? 'on' : ''} onClick={() => go({ ply: v.at, v: v.id, k })}>{(w || !k) && <small>{moveNo(a, i)}{w ? '.' : '…'}</small>}{itSan(p.san)}{LOUD.includes(p.cls) && <Mark c={p.cls} />}</button>;
      })}
    </div>
  );
  return (
    <div class="moves" ref={box} aria-label="Mosse">
      {rows.map((r) => (
        <>
          <div class="mv" key={r[0]}><span>{moveNo(a, r[0])}</span>
            {moverOf(a, r[0]) === 'b' && <span />}
            {r.map((i) => { const p = a.plies[i]; return <button key={i} class={cur.v === null && i + 1 === cur.ply ? 'on' : ''} onClick={() => go({ ply: i + 1, v: null, k: 0 })}><b>{itSan(p.san)}</b>{LOUD.includes(p.cls) ? <Mark c={p.cls} /> : p.cls === 'book' ? <Mark c="book" /> : null}{p.spent !== undefined && <small>{time(p.spent)}</small>}</button>; })}
          </div>
          {vars.filter((v) => r.includes(v.at) || (v.at === a.plies.length && r.includes(v.at - 1))).map((v) => <Trial key={v.id} v={v} />)}
        </>
      ))}
    </div>
  );
}

/** Le tre linee migliori, sempre più profonde finché resti lì. */
export function useLines(fen: string, on: boolean): { depth: number; lines: PV[] } {
  const [r, set] = useState<{ fen: string; depth: number; lines: PV[] }>({ fen: '', depth: 0, lines: [] });
  useEffect(() => {
    if (!on) return;
    const c = new AbortController(), t = setTimeout(() => {
      let last = 0;
      const put = (x: { fen: string; depth: number; lines: PV[] }) => { if (!c.signal.aborted) set({ fen: x.fen, depth: x.depth, lines: x.lines }); };
      getWatch().go(fen, { nodes: 6e6, multipv: 3, signal: c.signal, onInfo: (x) => { const n = Date.now(); if (n - last > 180) (last = n), put(x); } }).then(put, () => {});
    }, 120);
    return () => (clearTimeout(t), c.abort());
  }, [fen, on]);
  return r.fen === fen ? r : { depth: 0, lines: [] };
}
export function Engine({ fen, me, lines, depth, play, spot }: { fen: string; me: Color; lines: PV[]; depth: number; play: (uci: string) => void; spot: (s: Shape[]) => void }) {
  const over = useMemo(() => !lines.length && depth === 0, [lines, depth]);
  const row = (l: PV) => {
    let f = fen;
    const out: string[] = [];
    for (const u of l.pv.slice(0, 7)) { out.push(itSan(sanOf(f, u))); f = next(f, u); if (!f) break; }
    return out;
  };
  return (
    <div class="engine">
      <header><h3>Mosse migliori adesso</h3><small>{over ? 'ci penso…' : `profondità ${depth}`}</small></header>
      <ol>
        {lines.map((l, i) => {
          const san = row(l), good = forSide(winPct(l.ev), me);
          return <li key={i}><button onClick={() => play(l.pv[0])} onPointerEnter={() => spot([{ from: sqIdx(l.pv[0].slice(0, 2)), to: sqIdx(l.pv[0].slice(2, 4)), kind: 'good' }])} onPointerLeave={() => spot([])}><b class={'ev ' + (good >= 55 ? 'up' : good <= 45 ? 'dn' : '')}>{evText(l.ev)}</b><strong>{inWords(fen, l.pv[0])}</strong><span>{san.slice(1).join(' ')}</span></button></li>;
        })}
      </ol>
    </div>
  );
}
import { Chess } from 'chess.js';
const next = (fen: string, u: string) => { try { const c = new Chess(fen); c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] ?? 'q' }); return c.fen(); } catch { return ''; } };

export function Mine({ fen, me, play }: { fen: string; me: Color; play: (uci: string) => void }) {
  const xs = useMemo(() => ways(items.value, fen, me), [fen, me, items.value]), total = xs.reduce((n, w) => n + w.n, 0);
  if (total < 2) return null;
  return (
    <div class="mine"><h3>Nelle tue partite, da qui</h3>
      <ul>{xs.slice(0, 5).map((w) => <li key={w.uci}><button onClick={() => play(w.uci)}><strong>{inWords(fen, w.uci)}</strong><small>{w.n === 1 ? '1 volta' : `${w.n} volte`}</small><Bar v={w.score * 100} tone={w.score >= 0.5 ? 'good' : 'bad'} /><small>{Math.round(w.score * 100)}%</small></button></li>)}</ul>
      <p class="soft">La barra dice quanti punti hai raccolto dopo quella mossa.</p>
    </div>
  );
}

const PHASES: [Phase, string][] = [['opening', 'Apertura'], ['middle', 'Mediogioco'], ['end', 'Finale']];
const grade = (x: number): Cls => (x >= 90 ? 'best' : x >= 80 ? 'excellent' : x >= 68 ? 'good' : x >= 55 ? 'inaccuracy' : x >= 40 ? 'mistake' : 'blunder');
export function Report({ g, a, me, jump }: { g: Game; a: Analysis; me: Color; jump: (p: number) => void }) {
  const foe = me === 'w' ? 'b' : 'w', name = (c: Color) => (c === 'w' ? g.white : g.black), first = moverOf(a, 0);
  const hits = (c: Color, k: Cls) => a.plies.flatMap((p, i) => (p.cls === k && moverOf(a, i) === c ? [i + 1] : [])), kinds = (['brilliant', 'great', 'best', 'excellent', 'good', 'book', 'inaccuracy', 'mistake', 'miss', 'blunder'] as Cls[]).filter((k) => hits('w', k).length + hits('b', k).length);
  const lv = { [me]: level(a, g, me, items.value), [foe]: level(a, g, foe, items.value) }, ph = PHASES.filter(([p]) => a.plies.filter((x) => x.phase === p).length >= 4);
  const Cnt = ({ c, k }: { c: Color; k: Cls }) => { const h = hits(c, k); return <td>{h.length ? <button class={'c-' + k} onClick={() => jump(h[0])} aria-label={`${CLS[k].plural} di ${name(c)}: vai alla prima`}>{h.length}</button> : <span>0</span>}</td>; };
  return (
    <table class="report">
      <thead><tr><td /><th>{name(me)}</th><th>{name(foe)}</th></tr></thead>
      <tbody>
        <tr class="acc"><th>Precisione</th><td><b class="us">{a.acc[me].toFixed(1).replace('.', ',')}</b></td><td><b>{a.acc[foe].toFixed(1).replace('.', ',')}</b></td></tr>
        {kinds.map((k) => <tr key={k}><th><Mark c={k} />{CLS[k].plural}</th><Cnt c={me} k={k} /><Cnt c={foe} k={k} /></tr>)}
      </tbody>
      {lv[me] && lv[foe] && <tbody class="sep"><tr class="acc"><th>Livello in questa partita<small>stima, confrontata con le tue altre</small></th><td><b class="us">{lv[me]}</b></td><td><b>{lv[foe]}</b></td></tr></tbody>}
      {ph.length > 1 && <tbody class="sep">{ph.map(([p, n]) => <tr key={p}><th>{n}</th>{([me, foe] as Color[]).map((c) => { const x = accOf(a.plies, first, c, undefined, p); return <td key={c}>{x ? <span title={Math.round(x) + '%'}><Mark c={grade(x)} /></span> : '–'}</td>; })}</tr>)}</tbody>}
    </table>
  );
}

/** Colori della scacchiera e forma dei pezzi. */
export const Looks = () => (<>
  <Pick label="Scacchiera" v={wood.value} set={(x) => (wood.value = x)} opts={[['salvia', 'Salvia'], ['noce', 'Noce'], ['mare', 'Mare'], ['grafite', 'Grafite'], ['viola', 'Viola']]} />
  <Pick label="Pezzi" v={men.value} set={(x) => (men.value = x)} opts={[['merida', 'Da libro'], ['classici', 'Classici']]} />
</>);
export const Pick = <T extends string>({ label, hint, v, set, opts }: { label: string; hint?: string; v: T; set: (x: T) => void; opts: [T, string][] }) => (
  <div class="opt"><span>{label}{hint && <small>{hint}</small>}</span><div class="seg" role="group" aria-label={label}>{opts.map(([k, n]) => <button key={k} class={v === k ? 'on' : ''} aria-pressed={v === k} onClick={() => set(k)}>{n}</button>)}</div></div>
);
const ON: ['on', string][] = [['on', 'Sì']], YN = [...ON, ['off', 'No']] as ['on' | 'off', string][];
export function Settings({ close }: { close: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.focus(); }, []);
  return (
    <div class="sheet" role="dialog" aria-label="Impostazioni della revisione" tabIndex={-1} ref={box} onKeyDown={(e) => e.key === 'Escape' && close()}>
      <header><h2>Impostazioni della revisione</h2><button class="round" aria-label="Chiudi" onClick={close}><Icon n="x" /></button></header>
      <Pick label="Voce" v={voice.value} set={(x) => ((voice.value = x), hush())} opts={YN} />
      <Pick label="Commenta" v={talk.value} set={(x) => (talk.value = x)} opts={[['all', 'Ogni mossa'], ['key', 'Solo dove conta']]} />
      <Pick label="Sui miei errori" hint="«Prova prima» ti fa cercare la mossa giusta senza dirti niente." v={askFirst.value} set={(x) => (askFirst.value = x)} opts={[['off', 'Spiega'], ['on', 'Prova prima']]} />
      <Pick label="Momenti chiave" v={keysFor.value} set={(x) => (keysFor.value = x)} opts={[['both', 'Di tutti e due'], ['me', 'Solo miei']]} />
      <Pick label="Frecce sulla scacchiera" v={arrows.value} set={(x) => (arrows.value = x)} opts={YN} />
      <Pick label="Suono dei pezzi" v={sound.value} set={(x) => (sound.value = x)} opts={YN} />
      <Looks />
      <label class="opt"><span>Velocità della voce</span><input type="range" min="0.8" max="1.4" step="0.05" value={rate.value} onInput={(e) => (rate.value = e.currentTarget.value)} /></label>
      <h3>Il tuo istruttore</h3>
      <Voices />
      <CastPicker />
    </div>
  );
}
export { Avatar, fenAt, reply };
