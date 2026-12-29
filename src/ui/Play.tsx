import { Chess } from 'chess.js';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { other, sqIdx, type Color } from '../core/board';
import { getLive } from '../core/engine';
import { fenAt, forSide, winPct } from '../core/game';
import { sayMove, type Shape } from '../core/words';
import { analyses, go } from '../store';
import { knock, knockSan } from './audio';
import { Board } from './Board';

type Level = 'umano' | 'perfetto';
/** Mossa dell'avversario. "Umano" sceglie tra mosse plausibili e ogni tanto si distrae, come a 200-600 punti. */
async function answer(fen: string, level: Level): Promise<string | null> {
  const legal = new Chess(fen).moves({ verbose: true });
  if (!legal.length) return null;
  if (level === 'perfetto') return (await getLive().go(fen, { nodes: 150000, multipv: 1 })).lines[0]?.pv[0] ?? null;
  if (Math.random() < 0.14) {
    const m = legal[Math.floor(Math.random() * legal.length)];
    return m.from + m.to + (m.promotion ?? '');
  }
  const { lines } = await getLive().go(fen, { nodes: 6000, multipv: 6 });
  const s = fen.split(' ')[1] === 'w' ? 1 : -1, top = lines[0].ev.cp * s;
  const w = lines.map((l) => Math.exp((l.ev.cp * s - top) / 130));
  let r = Math.random() * w.reduce((a, b) => a + b, 0);
  return (lines.find((_, i) => (r -= w[i]) <= 0) ?? lines[0]).pv[0];
}

export function PlayOut({ fen: start, me, level: l0, title, intro, goal = 'win', onEnd, exits }: { fen: string; me: Color; level: Level; title: string; intro: string; goal?: 'win' | 'draw'; onEnd?: (won: boolean, drew: boolean) => void; exits: preact.ComponentChildren }) {
  const [hist, setHist] = useState<{ fen: string; uci: string }[]>([]);
  const [level, setLevel] = useState<Level>(l0);
  const [hint, setHint] = useState<{ shapes: Shape[]; text: string } | null>(null);
  const run = useRef(0);
  const fen = hist.length ? hist[hist.length - 1].fen : start, c = useMemo(() => new Chess(fen), [fen]);
  const over = c.isGameOver(), mated = c.isCheckmate(), won = (mated && c.turn() !== me) || (over && !mated && goal === 'draw');
  const push = (uci: string) => {
    const x = new Chess(fen), m = x.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] ?? 'q' });
    knockSan(m.san);
    setHint(null);
    setHist((h) => [...h, { fen: x.fen(), uci }]);
  };
  useEffect(() => { run.current++; setHist([]); setHint(null); }, [start]);
  useEffect(() => {
    if (over) {
      knock(won ? 'good' : 'bad');
      onEnd?.(won, over && !mated);
      return;
    }
    if (c.turn() === me) return;
    const mineRun = run.current;
    const t = Date.now();
    answer(fen, level).then((u) => u && setTimeout(() => mineRun === run.current && push(u), Math.max(0, 450 - (Date.now() - t))));
  }, [fen]);
  const help = async () => {
    const r = await getLive().go(fen, { nodes: 200000, multipv: 1 }), u = r.lines[0]?.pv[0];
    if (!u) return;
    const w = forSide(winPct(r.lines[0].ev), me), mate = r.lines[0].ev.mate;
    setHint({ shapes: [{ from: sqIdx(u.slice(0, 2)), to: sqIdx(u.slice(2, 4)), kind: 'good' }], text: `${sayMove(fen, u, me)}. ${mate ? `Matto in ${Math.abs(mate)}.` : w > 80 ? 'Sei ancora vincente.' : w > 45 ? 'Partita aperta.' : 'Sei in difficoltà.'}` });
  };
  const undo = () => { run.current++; setHint(null); setHist((h) => h.slice(0, c.turn() === me ? -2 : -1)); };
  // avviso di stallo: re solo quasi senza mosse
  const foe = c.fen().split(' ')[0].replace(/[^a-zA-Z]/g, '').split('').filter((p) => (p === p.toUpperCase() ? 'w' : 'b') !== me);
  const msg = mated ? (won ? 'Matto. L’hai chiusa.' : 'Matto subito. Riprova dalla posizione di partenza.') : over && goal === 'draw' ? 'Patta: era quello che ti serviva.' : c.isStalemate() ? 'Stallo: è patta. Il re non aveva più mosse legali.' : c.isInsufficientMaterial() ? 'Patta: non c’è più materiale per dare matto.' : over ? 'Patta.' : '';
  return (
    <div class="desk">
      <section class="stage solo-stage"><Board fen={fen} view={me} last={hist.length ? hist[hist.length - 1].uci : null} shapes={hint?.shapes} canMove={over ? null : me} onMove={c.turn() === me && !over ? push : undefined} label={title} /></section>
      <section class="panel"><div class="note">
        <p class="soft">{goal === 'draw' ? 'Obiettivo: non perdere' : 'Obiettivo: vincere'}</p>
        <h1>{title}</h1>
        {msg ? <p class={'verdict ' + (won ? 'ok' : 'no')}>{msg}</p> : <p>{intro}</p>}
        {!over && foe.length === 1 && <p class="ask">Prima di muovere: <strong>dopo questa mossa gli resta una mossa legale?</strong></p>}
        {hint && <p class="said">{hint.text}</p>}
        <p class="row">Avversario {(['umano', 'perfetto'] as Level[]).map((l) => <button key={l} class={'btn' + (level === l ? ' main' : '')} onClick={() => setLevel(l)}>{l === 'umano' ? 'Del tuo livello' : 'Perfetto'}</button>)}</p>
        <div class="row">
          {!over && c.turn() === me && <button class="btn" onClick={help}>Aiutami</button>}
          {hist.length > 1 && <button class="btn" onClick={undo}>Riprendi la mossa</button>}
          {hist.length > 0 && <button class="btn" onClick={() => { run.current++; setHist([]); setHint(null); }}>Ricomincia</button>}
          {exits}
        </div>
      </div></section>
    </div>
  );
}

export function PlayPage({ path }: { path: string }) {
  const [id, ply, side] = path.split('/'), a = analyses.value.get(id), me = (side === 'b' ? 'b' : 'w') as Color;
  if (!a) return null;
  const fen = fenAt(a, +ply), turn = fen.split(' ')[1];
  return <PlayOut fen={fen} me={me} level="umano" title="Rigioca da qui" intro={`Riparti da questo momento ${turn === me ? 'e tocca a te' : 'e muove l’avversario'}. Vediamo se stavolta va diversamente.`}
    exits={<button class="btn" onClick={() => go(`partita/${id}/${ply}`)}>Torna alla revisione</button>} />;
}
export { other };
