import { fenAt, sanOf } from '../core/game';
import { compare, foeName, ilPc, pc, type Snapshot, type Habit, type Mood, type Ref } from '../core/coach';
import { useState } from 'preact/hooks';
import { sqIdx } from '../core/board';
import { HABIT, itSan, note, sayMove, type Demo } from '../core/words';
import { analyses, analyzeMany, batch, book, booking, games, go, goal, habitsNow, items, mine, moodNow, oldOnes, profileNow, studyOpenings } from '../store';
import { Board } from './Board';
import { DemoSteps, useDemo } from './Demo';
import { Bar, day, Empty } from './bits';

export function Minis({ refs, max = 4 }: { refs: Ref[]; max?: number }) {
  return (
    <div class="minis">
      {refs.slice(0, max).map((r) => {
        const g = games.value.get(r.game), a = analyses.value.get(r.game);
        if (!g || !a) return null;
        return <button key={r.game + r.ply} onClick={() => go(`partita/${r.game}/${r.ply}`)}><Board small fen={fenAt(a, r.ply)} view={g.me!} last={a.plies[r.ply - 1].uci} shapes={note(a, r.ply, g.me!).shapes} /><span>{foeName(g)}, {day(g.end)}</span></button>;
      })}
    </div>
  );
}

export function Coach() {
  const p = profileNow.value, m = moodNow.value, hs = habitsNow.value, todo = mine.value.filter((g) => !analyses.value.has(g.id));
  if (!mine.value.length) return <Empty title="L’istruttore non ti conosce ancora"><p>Collega il tuo nickname di chess.com e analizza qualche partita.</p><button class="btn main" onClick={() => go('collega')}>Collega chess.com</button></Empty>;
  return (
    <div class="coach">
      {p ? (
        <header class="type"><p class="soft">Sulle ultime {p.n} partite analizzate giochi come</p><h2>{p.type.name}</h2><p class="lead">{p.type.text}</p></header>
      ) : (
        <header class="type"><h2>Mi servono almeno 3 partite analizzate</h2><p class="lead">Più ne vedo, più i consigli diventano tuoi. Con 20 partite il quadro è già affidabile.</p></header>
      )}
      {todo.length > 0 && !batch.value && <div class="row"><button class="btn main" onClick={() => analyzeMany(todo.slice(0, 20).map((g) => g.id))}>Analizza {Math.min(20, todo.length) === 1 ? 'un’altra partita' : `altre ${Math.min(20, todo.length)} partite`}</button></div>}

      {hs.length > 0 && p && (
        <section>
          <h2>Su cosa lavorare, in ordine</h2>
          <p>In cima c'è l'errore che ti costa di più, non quello più frequente.</p>
          <ol class="habits">{hs.slice(0, 4).map((h) => <HabitRow key={h.tag} h={h} top={hs[0].cost} n={p.n} />)}</ol>
        </section>
      )}
      {p && p.lost.n > 0 && (
        <section>
          <h2>{p.lost.gift ? `${p.lost.gift} sconfitte su ${p.lost.n} sono nate da una sola mossa` : 'Le tue sconfitte non dipendono da una mossa sola'}</h2>
          <p>{p.lost.gift ? 'Fino a lì eri pari o avanti, dopo non sei più rientrato. Queste sono le mosse.' : 'Di solito scivoli un po’ alla volta: guarda la precisione per fase qui sotto.'}</p>
          <Minis refs={p.lost.refs} />
        </section>
      )}
      {mine.value.length >= 8 && <Rut />}
      <Then />
      {m && <Head m={m} />}
      {p && (
        <section>
          <h2>Il tuo stile</h2>
          <div class="axes">{p.axes.map((x) => <div key={x.name}><span>{x.low}</span><span>{x.high}</span><div class="track"><i style={{ left: x.at * 100 + '%' }} /></div><em>{x.fact}</em></div>)}</div>
          <h3>Precisione per fase</h3>
          <div class="bars">{p.phase.filter((f) => f.n > 5).map((f) => <div key={f.p}><span>{f.name}</span><Bar v={f.acc} tone="lamp" /><b>{Math.round(f.acc)}%</b></div>)}</div>
        </section>
      )}
      {p && p.openings.length > 0 && (
        <section>
          <h2>Le tue aperture</h2>
          <div class="scroll"><table class="ops"><thead><tr><th>Apertura</th><th>Con il</th><th>Partite</th><th>Punti</th><th>Dopo 10 mosse</th></tr></thead>
            <tbody>{p.openings.slice(0, 8).map((o) => <tr key={o.name + o.me}><td>{o.name}</td><td>{o.me === 'w' ? 'Bianco' : 'Nero'}</td><td>{o.r.n}</td><td>{pc(o.r.score)}</td><td>{o.at10 > 57 ? 'meglio tu' : o.at10 < 43 ? 'meglio lui' : 'pari'}</td></tr>)}</tbody></table></div>
        </section>
      )}
    </div>
  );
}

/** Le mosse d'apertura sbagliate che ripeti. */
function Rut() {
  const b = book.value, [open, setOpen] = useState<number | null>(null), fresh = mine.value.length - (b?.n ?? 0);
  return (
    <section>
      <h2>{b?.list.length ? 'Gli errori di apertura che ripeti' : 'Cerca gli errori di apertura che ripeti'}</h2>
      <p>{!b ? 'Prendo tutte le tue partite, trovo le posizioni in cui torni sempre e controllo cosa ci giochi. Correggerne una sola vale per tutte le prossime volte.' : b.list.length ? `Su ${b.n} partite. Correggerne uno vale per tutte le prossime volte.` : `Su ${b.n} partite non ripeti nessuna mossa d'apertura davvero sbagliata. Ottimo segno.`}</p>
      {b?.list.map((v, i) => <Spot key={v.fen + v.usual.uci} v={v} open={open === i} toggle={() => setOpen(open === i ? null : i)} />)}
      {(!b || fresh >= 10 || booking.value) && <button class={'btn' + (b ? '' : ' main')} disabled={!!booking.value} onClick={studyOpenings}>{booking.value ?? (b ? 'Ricontrolla con le partite nuove' : 'Cercali adesso')}</button>}
    </section>
  );
}
function Spot({ v, open, toggle }: { v: NonNullable<typeof book.value>['list'][0]; open: boolean; toggle: () => void }) {
  const [demo, setDemo] = useState<Demo | null>(null), d = useDemo(demo, v.me), best = itSan(sanOf(v.fen, v.best)), usual = itSan(v.usual.san);
  const ar = (u: string, kind: 'good' | 'bad') => ({ from: sqIdx(u.slice(0, 2)), to: sqIdx(u.slice(2, 4)), kind });
  return (
    <article class="spot">
      <Board fen={demo ? d.fen : v.fen} view={v.me} last={demo ? d.uci : null} small shapes={demo ? [] : [ar(v.usual.uci, 'bad'), ar(v.best, 'good')]} />
      <div>
        <h3>Qui giochi {usual}, ma è meglio {best}</h3>
        <p>Ci sei arrivato {v.n} volte con il {v.me === 'w' ? 'Bianco' : 'Nero'} e {v.usual.n} volte hai scelto {usual}, raccogliendo {ilPc(v.usual.score)} dei punti. {sayMove(v.fen, v.best, v.me)}: questa è quella da ricordare.</p>
        {demo ? <DemoSteps demo={d} title="" tone={demo.tone} close="Chiudi" onClose={() => setDemo(null)} /> : (
          <div class="row">
            <button class="btn tone-bad" onClick={() => setDemo({ label: '', start: v.fen, ucis: [v.usual.uci, ...v.reply.slice(0, 4)], tone: 'bad' })}>Perché {usual} non va</button>
            <button class="btn tone-good" onClick={() => setDemo({ label: '', start: v.fen, ucis: v.pv.slice(0, 5), tone: 'good' })}>Come si gioca {best}</button>
          </div>
        )}
        <button class="link" aria-expanded={open} onClick={toggle}>Come ci arrivi</button>
        {open && <p>{v.path.map((s, i) => (i % 2 ? '' : `${i / 2 + 1}. `) + itSan(s)).join(' ')}</p>}
      </div>
    </article>
  );
}

/** Com'eri, come sei. */
function Then() {
  const c = compare(items.value);
  if (!c) return oldOnes.value.length >= 5 && !batch.value ? (
    <section><h2>Com'eri, come sei</h2><p>Hai partite di qualche settimana fa mai analizzate. Le guardo e ti dico cosa è cambiato davvero.</p><button class="btn" onClick={() => analyzeMany(oldOnes.value)}>Analizza {oldOnes.value.length} partite vecchie</button></section>
  ) : null;
  const [a, b] = c, rows: [string, (s: Snapshot) => number | null, (n: number) => string, boolean, number][] = [
    ['Punteggio medio', (s) => s.rating, (n) => String(n), true, 10],
    ['Precisione', (s) => s.acc, (n) => Math.round(n) + '%', true, 1.5],
    ['Errori gravi a partita', (s) => s.errors, (n) => n.toFixed(1).replace('.', ','), false, 0.3],
    ['Pezzi regalati a partita', (s) => s.gifts, (n) => n.toFixed(1).replace('.', ','), false, 0.2],
    ['Partite con arrocco', (s) => s.castled, pc, true, 0.08],
  ];
  return (
    <section>
      <h2>Com'eri, come sei</h2>
      <div class="scroll"><table class="ops then"><thead><tr><th /><th>{day(a.from)} – {day(a.to)}</th><th>{day(b.from)} – {day(b.to)}</th><th /></tr></thead>
        <tbody>{rows.map(([n, f, show, up, eps]) => {
          const x = f(a), y = f(b);
          if (x === null || y === null) return null;
          const d = (y - x) * (up ? 1 : -1);
          return <tr key={n}><td>{n}</td><td>{show(x)}</td><td><strong>{show(y)}</strong></td><td class={Math.abs(d) < eps ? 'soft' : d > 0 ? 'ok' : 'no'}>{Math.abs(d) < eps ? 'come prima' : d > 0 ? 'meglio' : 'peggio'}</td></tr>;
        })}</tbody></table></div>
      <p class="soft">{a.n} partite per parte: un'indicazione, non una sentenza.</p>
    </section>
  );
}

function HabitRow({ h, top, n }: { h: Habit; top: number; n: number }) {
  const x = HABIT[h.tag];
  return (
    <li>
      <div><h3>{x.name}</h3><p>{x.long} {h.n === 1 ? 'Una volta' : `${h.n} volte`} in {n} partite.{h.trend !== null && Math.abs(h.trend) > 0.2 && <strong class={h.trend < 0 ? 'ok' : 'no'}> {h.trend < 0 ? `In calo del ${Math.round(-h.trend * 100)}%.` : 'In aumento nelle ultime partite.'}</strong>}</p>
        <Bar v={(h.cost / top) * 100} tone="bad" /><p class="ask">Chiediti: <strong>{x.ask}</strong></p>
        <button class="btn" onClick={() => go('allenamento/errori/' + h.tag)}>Allena questo</button></div>
      <Minis refs={h.refs} max={2} />
    </li>
  );
}

function Head({ m }: { m: Mood }) {
  const slots = m.slots.filter((s) => s.r.n > 0), enough = m.tilt.n >= 5;
  return (
    <section>
      <h2>Testa e orologio</h2>
      <p>Su {m.all.n} partite. Il punteggio conta 1 per la vittoria e mezzo per la patta.</p>
      <div class="two">
        <div><h3>Quando rendi</h3><div class="bars">{slots.map((s) => <div key={s.name}><span>{s.name} <small>{s.hours}</small></span><Bar v={s.r.score * 100} tone="lamp" /><b>{pc(s.r.score)}</b><small>{s.r.n} {s.r.n === 1 ? 'partita' : 'partite'}</small></div>)}</div></div>
        <div><h3>Dopo due sconfitte di fila</h3>
          {enough ? <>
            <div class="bars"><div><span>A mente fresca</span><Bar v={m.calm.score * 100} tone="good" /><b>{pc(m.calm.score)}</b><small>{m.calm.n} partite</small></div><div><span>Dopo due perse</span><Bar v={m.tilt.score * 100} tone="bad" /><b>{pc(m.tilt.score)}</b><small>{m.tilt.n} partite</small></div></div>
            <p>{m.tiltPoints < 0 ? `Le partite giocate per rifarti ti sono costate ${-m.tiltPoints} punti in tutto.` : 'Finora continuare dopo due sconfitte non ti è costato punti.'}</p>
          </> : <p>Hai continuato a giocare dopo due sconfitte di fila solo {m.tilt.n} volte: troppo poche per un numero serio.</p>}
        </div>
      </div>
      {m.white.n > 4 && m.black.n > 4 && <div class="bars"><div><span>Con il Bianco</span><Bar v={m.white.score * 100} tone="lamp" /><b>{pc(m.white.score)}</b><small>{m.white.n} partite</small></div><div><span>Con il Nero</span><Bar v={m.black.score * 100} tone="lamp" /><b>{pc(m.black.score)}</b><small>{m.black.n} partite</small></div></div>}
      {m.rating.length > 3 && <Climb m={m} />}
    </section>
  );
}

export function Climb({ m }: { m: Mood }) {
  const xs = m.rating.slice(-200), g = Math.max(100, +goal.value || 1000), now = xs[xs.length - 1].r, step = Math.min(g, Math.floor(now / 100) * 100 + 100);
  const lo = Math.min(...xs.map((x) => x.r)) - 15, hi = Math.max(step, ...xs.map((x) => x.r)) + 15, y = (r: number) => 100 - ((r - lo) / (hi - lo)) * 100;
  const best = Math.max(...m.rating.map((x) => x.r));
  return (
    <div class="climb">
      <h3>La salita</h3>
      <div class="plot"><svg viewBox="0 0 1000 100" preserveAspectRatio="none" role="img" aria-label={`Punteggio attuale ${now}`}><line class="goal" x1="0" x2="1000" y1={y(step)} y2={y(step)} /><polyline points={xs.map((x, i) => `${(i / (xs.length - 1)) * 1000},${y(x.r)}`).join(' ')} /></svg><span style={{ top: y(step) + '%' }}>{step}</span></div>
      <p>Adesso <strong>{now}</strong>, record {best}. {now >= g ? 'Obiettivo raggiunto: alzalo.' : <>Prossima tappa <strong>{step}</strong>, obiettivo <input aria-label="Obiettivo di punteggio" inputMode="numeric" value={goal.value} onChange={(e) => (goal.value = String(Math.max(100, Math.min(3500, +e.currentTarget.value || 1000))))} />.</>}</p>
    </div>
  );
}
export { items };
