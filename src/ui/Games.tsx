import { useState } from 'preact/hooks';
import { isSerious, moverOf } from '../core/game';
import { myRating } from '../core/coach';
import { analyses, analyzeMany, batch, gameList, go, nick, stopBatch, sync, syncing } from '../store';
import { inClaude } from '../platform';
import { Bar, day, Empty, Icon, Res, versus } from './bits';
import { Paste } from './Home';

const F = [['all', 'Tutte'], ['win', 'Vinte'], ['loss', 'Perse'], ['draw', 'Patte'], ['w', 'Col Bianco'], ['b', 'Col Nero']] as const;
export function Games() {
  const [f, setF] = useState<string>('all'), [q, setQ] = useState(''), [max, setMax] = useState(40);
  const xs = gameList.value.filter((g) => (f === 'all' || g.outcome === f || g.me === f) && (!q || (g.white + g.black).toLowerCase().includes(q.toLowerCase())));
  const todo = xs.filter((g) => !analyses.value.has(g.id));
  if (!gameList.value.length) return <Empty title="Ancora nessuna partita"><p>Collega chess.com dalla pagina iniziale, oppure incolla qui un PGN.</p><Paste open={false} /></Empty>;
  return (
    <div class="page">
      <h1>Partite</h1>
      <div class="tools">
        <div class="chips">{F.map(([k, n]) => <button key={k} class={f === k ? 'on' : ''} aria-pressed={f === k} onClick={() => setF(k)}>{n}</button>)}</div>
        <input type="search" placeholder="Cerca avversario" aria-label="Cerca avversario" value={q} onInput={(e) => setQ(e.currentTarget.value)} />
        {nick.value && !inClaude && <button class="btn" disabled={!!syncing.value} onClick={() => sync()}><Icon n="sync" />{syncing.value ?? 'Aggiorna'}</button>}
        {batch.value ? <button class="btn" onClick={stopBatch}>Ferma l'analisi</button> : todo.length > 0 && <button class="btn main" onClick={() => analyzeMany(todo.slice(0, 25).map((g) => g.id))}>Analizza {Math.min(25, todo.length) === 1 ? 'una partita' : `${Math.min(25, todo.length)} partite`}</button>}
      </div>
      <ul class="games">
        {xs.slice(0, max).map((g) => {
          const a = analyses.value.get(g.id), me = g.me ?? 'w', bad = a?.plies.filter((p, i) => moverOf(a, i) === me && isSerious(p.cls)).length;
          return (
            <li key={g.id}><button onClick={() => go('partita/' + g.id)}>
              <Res g={g} /><i class={'side-' + me} title={me === 'w' ? 'Bianco' : 'Nero'} />
              <strong>{versus(g)}</strong><span class="when">{day(g.end)}</span><span class="rt">{myRating(g) ?? ''}</span>
              <span class="op">{a?.opening?.family ?? ''}</span>
              {a ? <span class="ac"><Bar v={a.acc[me]} tone="lamp" />{Math.round(a.acc[me])}%<small>{bad ? (bad === 1 ? '1 errore' : bad + ' errori') : 'nessun errore'}</small></span> : <span class="ac soft">Da analizzare</span>}
            </button></li>
          );
        })}
      </ul>
      {xs.length > max && <button class="btn" onClick={() => setMax(max + 60)}>Mostra altre</button>}
      {!xs.length && <p>Nessuna partita con questi filtri.</p>}
      <Paste open={false} />
    </div>
  );
}
