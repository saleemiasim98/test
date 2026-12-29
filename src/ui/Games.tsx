import { useMemo, useState } from 'preact/hooks';
import { fenAt, isSerious, moverOf, parsePgn, type Game } from '../core/game';
import { myRating } from '../core/coach';
import { analyses, analyzeMany, batch, club, gameList, go, nick, star, stopBatch, sync, syncing } from '../store';
import { inClaude } from '../platform';
import { Board } from './Board';
import { day, Empty, Icon, Mark, Res, versus } from './bits';
import { Minis } from './Coach';
import { Paste } from './Home';

const ends = new Map<string, { fen: string; last: string | null }>();
/** Come è finita: dall'analisi se c'è, altrimenti rileggendo il PGN una volta sola. */
export function lastOf(g: Game) {
  const a = analyses.value.get(g.id);
  if (a) return { fen: fenAt(a, a.plies.length), last: a.plies[a.plies.length - 1]?.uci ?? null };
  const hit = ends.get(g.id);
  if (hit) return hit;
  let r: { fen: string; last: string | null } = { fen: '8/8/8/8/8/8/8/8 w - - 0 1', last: null };
  try { const m = parsePgn(g.pgn).moves, z = m[m.length - 1]; if (z) r = { fen: z.after, last: z.from + z.to }; } catch { /* PGN illeggibile */ }
  ends.set(g.id, r);
  return r;
}
const F = [['all', 'Tutte'], ['win', 'Vinte'], ['loss', 'Perse'], ['draw', 'Patte'], ['w', 'Col Bianco'], ['b', 'Col Nero'], ['gem', 'Geniali'], ['fav', 'Preferite']] as const;
/** Le tue mosse geniali: da ogni partita, il numero di semimossa. */
export const gemsOf = (g: Game): number[] => { const a = analyses.value.get(g.id); return !a || !g.me ? [] : a.plies.flatMap((p, i) => (p.cls === 'brilliant' && moverOf(a, i) === g.me ? [i + 1] : [])); };
const T = [['', 'Tutti i tempi'], ['rapid', 'Rapid'], ['blitz', 'Blitz'], ['bullet', 'Bullet'], ['daily', 'Giornaliere'], ['bot', 'Al circolo'], ['pgn', 'Incollate']] as const;
export function Games() {
  const [f, setF] = useState<string>('all'), [t, setT] = useState(''), [q, setQ] = useState(''), [max, setMax] = useState(24), fav = new Set(club.value.fav);
  const xs = useMemo(() => gameList.value.filter((g) => (f === 'all' || g.outcome === f || g.me === f || (f === 'fav' && fav.has(g.id)) || (f === 'gem' && gemsOf(g).length > 0)) && (!t || g.timeClass === t) && (!q || (g.white + g.black).toLowerCase().includes(q.toLowerCase()))), [gameList.value, f, t, q, club.value.fav, analyses.value]);
  const unseen = gameList.value.filter((g) => g.me && !analyses.value.has(g.id)), shine = f === 'gem' ? xs.flatMap((g) => gemsOf(g).map((ply) => ({ game: g.id, ply }))) : [];
  const todo = xs.filter((g) => !analyses.value.has(g.id)), kinds = new Set(gameList.value.map((g) => g.timeClass));
  if (!gameList.value.length) return <Empty title="Ancora nessuna partita"><p>Collega chess.com, gioca al circolo oppure incolla qui un PGN.</p><div class="row"><button class="btn main" onClick={() => go('collega')}>Collega chess.com</button><button class="btn" onClick={() => go('gioca')}>Gioca al circolo</button></div><Paste open={false} /></Empty>;
  const n = Math.min(25, todo.length);
  return (
    <div class="page">
      <header class="head row-head"><h1>Partite</h1><div class="row">
        {nick.value && !inClaude && <button class="btn" disabled={!!syncing.value} onClick={() => sync()}><Icon n="sync" />{syncing.value ?? 'Aggiorna'}</button>}
        {batch.value ? <button class="btn" onClick={stopBatch}>Ferma l’analisi</button> : n > 0 && <button class="btn main" onClick={() => analyzeMany(todo.slice(0, 25).map((g) => g.id))}>Analizza {n === 1 ? 'una partita' : `${n} partite`}</button>}</div></header>
      <div class="tools">
        <div class="chips">{F.map(([k, name]) => <button key={k} class={f === k ? 'on' : ''} aria-pressed={f === k} onClick={() => setF(k)}>{name}</button>)}</div>
        <select aria-label="Tipo di partita" value={t} onChange={(e) => setT(e.currentTarget.value)}>{T.filter(([k]) => !k || kinds.has(k)).map(([k, name]) => <option key={k} value={k}>{name}</option>)}</select>
        <input type="search" placeholder="Cerca avversario" aria-label="Cerca avversario" value={q} onInput={(e) => setQ(e.currentTarget.value)} />
      </div>
      {f === 'gem' && <section class="block"><h2>{shine.length ? (shine.length === 1 ? 'Una mossa geniale' : `${shine.length} mosse geniali`) : 'Ancora nessuna mossa geniale'}</h2>
        <p class="soft">Una mossa è geniale quando dai del materiale e resta la migliore. {unseen.length > 0 && `Le cerco solo nelle partite analizzate: ne ${unseen.length === 1 ? 'manca una' : `mancano ${unseen.length}`}.`}</p>
        {unseen.length > 0 && !batch.value && <div class="row"><button class="btn" onClick={() => analyzeMany(unseen.slice(0, 50).map((g) => g.id))}>Cercale in altre {Math.min(50, unseen.length)} partite</button></div>}
        {shine.length > 0 && <Minis refs={shine} max={24} />}</section>}
      <ul class="games">
        {xs.slice(0, max).map((g) => {
          const a = analyses.value.get(g.id), me = g.me ?? 'w', gems = gemsOf(g), bad = a?.plies.filter((p, i) => moverOf(a, i) === me && isSerious(p.cls)).length, e = lastOf(g);
          return (
            <li key={g.id}><button class="row-game" onClick={() => go('partita/' + g.id)}>
              <Board small fen={e.fen} view={me} last={e.last} />
              <span class="who2"><strong>{versus(g)}</strong><small><Res g={g} />{g.me && `, col ${me === 'w' ? 'Bianco' : 'Nero'}`}</small></span>
              <span class="op">{a?.opening?.family ?? ''}<small>{day(g.end)}{myRating(g) ? `, ${myRating(g)} punti` : ''}</small></span>
              {a ? <span class="ac"><b>{Math.round(a.acc[me])}%</b><small>{bad ? (bad === 1 ? '1 errore' : bad + ' errori') : 'nessun errore'}</small></span> : <span class="ac soft"><small>Da analizzare</small></span>}
            </button>{gems.length > 0 && <button class="gems" title="Vai alla mossa geniale" aria-label={`${gems.length === 1 ? 'Una mossa geniale' : gems.length + ' mosse geniali'}: vai alla prima`} onClick={() => go(`partita/${g.id}/${gems[0]}`)}><Mark c="brilliant" />{gems.length > 1 && gems.length}</button>}<button class={'round star' + (fav.has(g.id) ? ' on' : '')} aria-pressed={fav.has(g.id)} aria-label="Preferita" onClick={() => star(g.id)}><Icon n="star" /></button></li>
          );
        })}
      </ul>
      {xs.length > max && <button class="btn" onClick={() => setMax(max + 40)}>Mostra altre</button>}
      {!xs.length && <p>Nessuna partita con questi filtri.</p>}
      <Paste open={false} />
    </div>
  );
}
