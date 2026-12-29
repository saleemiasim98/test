// Analisi libera: una posizione qualsiasi, composta, incollata o presa dall'inizio, con il motore e le tue partite accanto.
import { Chess, validateFen } from 'chess.js';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { inCheck, kingSq, other, parseBoard, sqIdx, type Color } from '../core/board';
import { getLive } from '../core/engine';
import { analyze, forSide, sanOf, winPct, type Analysis } from '../core/game';
import { openingAt, planFor } from '../core/openings';
import { boardFen } from '../core/solo';
import { evText, headline, note, type Shape } from '../core/words';
import { inClaude } from '../platform';
import { arrows, club, go, mark, openText, say } from '../store';
import { knockSan } from './audio';
import { Board, pieceUrl } from './Board';
import { Icon, Mark, useKeys } from './bits';
import { playFrom } from './Learn';
import { Engine, Mine, useLines } from './parts';
import { Sheet } from './Table';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
type Node = { fen: string; uci: string; san: string };
/** Quello che stavi guardando resta finché l'app è aperta. */
let kept: { start: string; xs: Node[]; at: number; view: Color } = { start: START, xs: [], at: 0, view: 'w' };
export const lookAt = (fen: string, view: Color = 'w') => { kept = { start: fen, xs: [], at: 0, view }; go('analisi'); };

export function Lab() {
  const [s, setS] = useState(kept), [on, setOn] = useState(true), [edit, setEdit] = useState(false), [spot, setSpot] = useState<Shape[]>([]), [text, setText] = useState(''), [seen, setSeen] = useState<{ k: string; a: Analysis } | null>(null);
  useEffect(() => { kept = s; }, [s]);
  const fen = s.at ? s.xs[s.at - 1].fen : s.start, prev = s.at > 1 ? s.xs[s.at - 2].fen : s.start, last = s.at ? s.xs[s.at - 1].uci : null, game = useMemo(() => new Chess(fen), [fen]), over = game.isGameOver();
  const best = useLines(fen, on && !edit && !over), top = best.lines[0], win = over ? (game.isCheckmate() ? (game.turn() === 'w' ? 0 : 100) : 50) : top ? winPct(top.ev) : null, turn = fen.split(' ')[1] as Color;
  const [bar, setBar] = useState(50);
  useEffect(() => { if (win !== null) setBar(win); }, [win]);
  const key = prev + last;
  useEffect(() => {
    if (!last || seen?.k === key) return;
    let ok = true;
    analyze({ id: 'x', pgn: `[FEN "${prev}"]\n1. ${sanOf(prev, last)}` }, getLive(), { quality: 'normal' }).then((a) => ok && setSeen({ k: key, a }), () => {});
    return () => { ok = false; };
  }, [key]);
  const now = seen?.k === key ? seen.a : null, by = prev.split(' ')[1] as Color, n = now ? note(now, 1, by) : null;
  const op = useMemo(() => { for (let i = s.at; i > 0; i--) { const o = openingAt(s.xs[i - 1].fen); if (o) return o; } return null; }, [s]);
  const play = (u: string) => {
    if (s.xs[s.at]?.uci === u) return setS({ ...s, at: s.at + 1 });
    const c = new Chess(fen), m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] ?? 'q' });
    knockSan(m.san);
    setSpot([]);
    setS({ ...s, xs: [...s.xs.slice(0, s.at), { fen: c.fen(), uci: m.from + m.to + (m.promotion ?? ''), san: m.san }], at: s.at + 1 });
  };
  const jump = (k: number) => setS({ ...s, at: Math.max(0, Math.min(s.xs.length, k)) });
  useKeys({ ArrowLeft: () => jump(s.at - 1), ArrowRight: () => jump(s.at + 1), Home: () => jump(0), End: () => jump(s.xs.length), f: () => setS({ ...s, view: other(s.view) }) }, [s]);
  const load = (f: string) => { setS({ start: f, xs: [], at: 0, view: f.split(' ')[1] === 'b' && f !== START ? 'b' : s.view }); setEdit(false); setText(''); };
  const paste = (t: string) => {
    const x = t.trim();
    if (!x) return;
    const w = x.split(/\s+/), f = w.length < 6 ? [...w, ...['', 'w', '-', '-', '0', '1'].slice(w.length)].join(' ') : x;
    if (/^[pnbrqkPNBRQK1-8/]+(\s|$)/.test(x) && x.includes('/')) { const v = validateFen(f); return v.ok ? load(f) : say('Questa posizione non è valida: ' + (v.error ?? ''), true); }
    void openText(x);
    setText('');
  };
  const copy = (t: string, ok: string) => navigator.clipboard.writeText(t).then(() => say(ok), () => say('Il browser non permette di copiare', true));
  if (edit) return <Editor fen={fen} view={s.view} done={load} back={() => setEdit(false)} />;
  const shapes: Shape[] = spot.length ? spot : on && top && arrows.value === 'on' && !over ? [{ from: sqIdx(top.pv[0].slice(0, 2)), to: sqIdx(top.pv[0].slice(2, 4)), kind: 'info' }] : [];
  const h = on ? forSide(bar, s.view) : 50;
  return (
    <div class="desk">
      <section class="stage solo-stage"><div class={'boardrow' + (on ? '' : ' bare')}>{on && <div class="evalbar" title="Chi sta meglio secondo il motore"><i style={{ height: h + '%' }} class={s.view === 'w' ? 'us' : 'them'} /><span class={h >= 50 ? 'low' : 'high'}>{top ? evText(top.ev).replace(/^[+−]/, '') : ''}</span></div>}
        <Board fen={fen} view={s.view} last={last} shapes={shapes} canMove="both" onMove={over ? undefined : play} badge={now && last ? { sq: sqIdx(last.slice(2, 4)), mark: '', cls: now.plies[0].cls } : null} label="Analisi" /></div></section>
      <section class="panel"><header class="bar"><button class="round thumb-only" aria-label="Indietro" onClick={() => go('')}><Icon n="prev" /></button><div class="title pad-l"><strong>Analisi</strong><small>{op ? op.name : turn === 'w' ? 'Muove il Bianco' : 'Muove il Nero'}</small></div>
        <button class="round" aria-label="Motore" title={on ? 'Spegni il motore' : 'Accendi il motore'} aria-pressed={on} onClick={() => setOn(!on)}><Icon n="bulb" /></button><button class="round" aria-label="Gira la scacchiera" onClick={() => setS({ ...s, view: other(s.view) })}><Icon n="flip" /></button></header>
        <div class="lab tall">
          {last && <div class="verdetto">{now && n ? <><h3><Mark c={now.plies[0].cls} />{headline(now, 1)}</h3>{n.text.slice(0, 2).map((t) => <p key={t}>{t}</p>)}</> : <p class="soft">Guardo la mossa…</p>}</div>}
          {!last && <p class="soft">Muovi i pezzi per tutti e due, oppure parti da una posizione tua.</p>}
          {on && !over && <Engine fen={fen} me={s.view} lines={best.lines} depth={best.depth} play={play} spot={setSpot} />}
          {over && <p class="verdict">{game.isCheckmate() ? 'Matto.' : 'Patta.'}</p>}
          {op && s.at <= op.ply + 1 && planFor(op.family, s.view) && <p class="soft">{planFor(op.family, s.view)}</p>}
          <Mine fen={fen} me={s.view} play={play} />
          <div class="row"><button class="btn" onClick={() => setEdit(true)}>Componi</button><button class="btn" onClick={() => playFrom(fen, turn)} disabled={over}>Gioca da qui</button><button class="btn" onClick={() => { mark((c) => ({ spots: [{ at: Date.now(), name: op?.name ?? 'Posizione', fen }, ...c.spots.filter((x) => x.fen !== fen)].slice(0, 40) }), false); say('Posizione salvata'); }}>Salva</button><button class="btn" onClick={() => copy(fen, 'Posizione copiata')}>Copia</button>{!inClaude && <button class="btn" onClick={() => shot(fen, s.view)}>Immagine</button>}{(s.xs.length > 0 || s.start !== START) && <button class="btn" onClick={() => load(START)}>Ricomincia</button>}</div>
          <form class="inline" onSubmit={(e) => { e.preventDefault(); paste(text); }}><input aria-label="Incolla una posizione o una partita" placeholder="Incolla una posizione (FEN) o una partita (PGN)" value={text} onInput={(e) => setText(e.currentTarget.value)} /><button class="btn" disabled={!text.trim()}>Apri</button></form>
          {club.value.spots.length > 0 && <div><h3>Salvate</h3><div class="grid4 tight">{club.value.spots.slice(0, 8).map((p) => <div class="mini" key={p.at}><button onClick={() => load(p.fen)}><Board small fen={p.fen} view="w" /><b>{p.name}</b></button><button class="tiny" aria-label="Elimina" onClick={() => mark((c) => ({ spots: c.spots.filter((x) => x.at !== p.at) }), false)}><Icon n="trash" /></button></div>)}</div></div>}
        </div>
        <Sheet san={s.xs.map((x) => x.san)} at={s.at} start={s.start} go={jump} />
        <footer class="nav"><button aria-label="Inizio" onClick={() => jump(0)}><Icon n="first" /></button><button aria-label="Indietro" onClick={() => jump(s.at - 1)}><Icon n="prev" /></button><button aria-label="Avanti" onClick={() => jump(s.at + 1)}><Icon n="next" /></button><button aria-label="Fine" onClick={() => jump(s.xs.length)}><Icon n="last" /></button></footer>
      </section>
    </div>
  );
}

function Editor({ fen, view, done, back }: { fen: string; view: Color; done: (f: string) => void; back: () => void }) {
  const [b, setB] = useState(() => parseBoard(fen)), [turn, setTurn] = useState<Color>(fen.split(' ')[1] as Color), [hand, setHand] = useState<string>('Q');
  const castle = [b[60] === 'K' && b[63] === 'R' && 'K', b[60] === 'K' && b[56] === 'R' && 'Q', b[4] === 'k' && b[7] === 'r' && 'k', b[4] === 'k' && b[0] === 'r' && 'q'].filter(Boolean).join('') || '-';
  const f = boardFen(b, `${turn} ${castle} - 0 1`), one = (p: string) => b.filter((x) => x === p).length === 1;
  const why = !one('K') || !one('k') ? 'Servono un re bianco e un re nero.' : b.some((p, i) => p.toLowerCase() === 'p' && (i < 8 || i > 55)) ? 'I pedoni non possono stare sulla prima o sull’ultima traversa.' : Math.max(Math.abs((kingSq(b, 'w') >> 3) - (kingSq(b, 'b') >> 3)), Math.abs((kingSq(b, 'w') & 7) - (kingSq(b, 'b') & 7))) < 2 ? 'I due re sono troppo vicini.' : inCheck(b, other(turn)) ? 'È sotto scacco chi non deve muovere: cambia il turno.' : !validateFen(f).ok ? 'Posizione non valida.' : '';
  const tap = (s: number) => setB(b.map((p, i) => (i === s ? (p === hand ? '' : hand) : p)));
  return (
    <div class="desk">
      <section class="stage solo-stage"><Board fen={f} view={view} onTap={tap} label="Componi la posizione" /></section>
      <section class="panel"><header class="bar"><button class="round" aria-label="Indietro" onClick={back}><Icon n="prev" /></button><div class="title"><strong>Componi la posizione</strong><small>Scegli un pezzo, poi tocca le case</small></div></header>
        <div class="palette">{['KQRBNP', 'kqrbnp'].map((r) => <div key={r}>{[...r].map((p) => <button key={p} class={hand === p ? 'on' : ''} aria-label={p} aria-pressed={hand === p} onClick={() => setHand(p)}><img src={pieceUrl(p)} alt="" /></button>)}</div>)}<button class={'btn' + (hand === '' ? ' on' : '')} aria-pressed={hand === ''} onClick={() => setHand('')}>Gomma</button></div>
        <div class="acts pad"><span>Muove</span>{(['w', 'b'] as Color[]).map((c) => <button key={c} class={'btn' + (turn === c ? ' on' : '')} onClick={() => setTurn(c)}>{c === 'w' ? 'Bianco' : 'Nero'}</button>)}</div>
        <div class="acts pad"><button class="btn" onClick={() => setB(new Array(64).fill(''))}>Vuota</button><button class="btn" onClick={() => setB(parseBoard(START))}>Posizione iniziale</button></div>
        <div class="fill">{why && <p class="pad ask">{why}</p>}</div>
        <div class="acts pad"><button class="btn main wide" disabled={!!why} onClick={() => done(f)}>Analizza questa posizione</button></div>
      </section>
    </div>
  );
}

/** Scarica la posizione come immagine, pronta da mandare. */
export async function shot(fen: string, view: Color) {
  const N = 1080, q = N / 8, cv = document.createElement('canvas'), css = getComputedStyle(document.documentElement);
  cv.width = cv.height = N;
  const x = cv.getContext('2d')!, b = parseBoard(fen), pic = (u: string) => new Promise<HTMLImageElement>((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = u; });
  try {
    for (let i = 0; i < 64; i++) { const c = view === 'w' ? i & 7 : 7 - (i & 7), r = view === 'w' ? i >> 3 : 7 - (i >> 3); x.fillStyle = css.getPropertyValue((r + c) % 2 ? '--dk' : '--lt').trim(); x.fillRect(c * q, r * q, q, q); if (b[i]) x.drawImage(await pic(pieceUrl(b[i])), c * q + q * 0.03, r * q + q * 0.03, q * 0.94, q * 0.94); }
    const blob = await new Promise<Blob | null>((ok) => cv.toBlob(ok, 'image/png'));
    if (!blob) throw 0;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'posizione.png';
    a.click();
    say('Immagine salvata fra i download');
  } catch { say('Non riesco a creare l’immagine in questo browser', true); }
}
