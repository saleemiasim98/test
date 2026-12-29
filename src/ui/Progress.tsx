// Progressi: quello che ha capito l'istruttore, i numeri, i traguardi.
import { byType, endings, handouts, localDay, medals, TYPES } from '../core/progress';
import { cards, club, days, go, items, mine, pzRating } from '../store';
import { letterOf, THEMES } from '../core/puzzles';
import { Coach } from './Coach';
import { Bar, Empty, Icon, Ring } from './bits';
import { Spark } from './Puzzles';

const TABS = [['', 'Istruttore'], ['numeri', 'Numeri'], ['traguardi', 'Traguardi']] as const;
export function Progress({ sub = '' }: { sub?: string }) {
  return (
    <div class="page">
      <header class="head"><h1>Progressi</h1>
        <div class="tabs" role="tablist">{TABS.map(([k, n]) => <button key={k} role="tab" aria-selected={sub === k} onClick={() => go('istruttore' + (k && '/' + k))}>{n}</button>)}</div></header>
      {sub === 'numeri' ? <Numbers /> : sub === 'traguardi' ? <Medals /> : <Coach />}
    </div>
  );
}
const it = (n: number) => n.toFixed(1).replace('.', ',');
function Numbers() {
  const gs = mine.value, rows = byType(gs), ends = endings(gs), h = handouts(items.value), z = club.value.pz, most = Math.max(1, ...ends.map((e) => e.win + e.loss));
  const th = THEMES.map((t) => ({ t, s: z.th[letterOf(t.key)] })).filter((x) => x.s && x.s[1] >= 3).sort((a, b) => a.s![0] / a.s![1] - b.s![0] / b.s![1]);
  if (!gs.length && !z.n) return <Empty title="Ancora nessun numero"><p>Collega chess.com o risolvi qualche problema.</p><button class="btn main" onClick={() => go('collega')}>Collega chess.com</button></Empty>;
  return (
    <div class="numbers">
      {rows.length > 0 && <section class="block"><h2>Risultati</h2><div class="types">{rows.map((r) => <article class="card" key={r.type}><small>{TYPES[r.type]}</small><p class="figure">{r.now ?? '–'}</p><p class="soft">Record {r.best ?? '–'}, {r.n} {r.n === 1 ? 'partita' : 'partite'}</p>
        <div class="wdl" role="img" aria-label={`${r.w} vinte, ${r.d} patte, ${r.l} perse`}><i class="w" style={{ flex: r.w }} /><i class="d" style={{ flex: r.d }} /><i class="l" style={{ flex: r.l }} /></div><p class="soft">{r.w} vinte, {r.d} patte, {r.l} perse</p></article>)}</div></section>}
      {ends.length > 0 && <section class="block"><h2>Come finiscono</h2><div class="ends">{ends.slice(0, 6).map((e) => <div key={e.name}><span>{e.name}</span><div class="twobar"><i class="w" style={{ width: (e.win / most) * 100 + '%' }} /><i class="l" style={{ width: (e.loss / most) * 100 + '%' }} /></div><small>{e.win} vinte, {e.loss} perse</small></div>)}</div></section>}
      {h && <section class="block"><h2>A partita, in media</h2><div class="types"><article class="card"><small>Pezzi lasciati in presa</small><p class="figure">{it(h.given)}</p></article><article class="card"><small>Pezzi gratis non visti</small><p class="figure">{it(h.missed)}</p></article><article class="card"><small>Precisione</small><p class="figure">{Math.round(items.value.reduce((s, { g, a }) => s + a.acc[g.me!], 0) / items.value.length)}%</p></article></div><p class="soft">Sulle {h.n} partite analizzate.</p></section>}
      {z.n > 0 && <section class="block"><h2>Problemi</h2><div class="two"><article class="card"><small>Punteggio</small><p class="figure">{pzRating.value}</p>{z.line.length > 2 && <Spark v={z.line} />}<p class="soft">{z.ok} risolti su {z.n}. Serie migliore: {z.best}.</p></article>
        <article class="card"><small>Dal più debole</small>{th.length ? <div class="bars">{th.slice(0, 6).map((x) => <div key={x.t.key}><span>{x.t.name}</span><Bar v={(x.s![0] / x.s![1]) * 100} tone="lamp" /><b>{Math.round((x.s![0] / x.s![1]) * 100)}%</b></div>)}</div> : <p class="soft">Servono almeno tre problemi per tema.</p>}</article></div></section>}
    </div>
  );
}
function Medals() {
  const k = club.value, learned = [...cards.value.values()].filter((c) => c.box >= 3).length;
  const ms = medals({ games: mine.value, items: items.value, solved: k.pz.ok, rush: Math.max(0, ...Object.values(k.pz.rush).map(Number)), days: days.value, lessons: Object.keys(k.lessons).length, bots: Object.entries(k.bots).filter(([, r]) => r[0] > 0).map(([b]) => b), masters: Object.keys(k.masters).length, vision: k.vision.case ?? 0, drills: learned }), got = ms.filter((m) => m.at >= m.goal).length;
  return (
    <div class="numbers">
      <section class="block"><h2>{days.value ? `${days.value} ${days.value === 1 ? 'giorno' : 'giorni'} di fila` : 'Comincia una serie'}</h2><Month set={new Set(k.days)} /><p class="soft">Conta ogni giorno in cui giochi al circolo, risolvi un problema o fai una lezione.</p></section>
      <section class="block"><h2>{got} traguardi su {ms.length}</h2><ul class="medals">{ms.map((m) => <li key={m.id} class={m.at >= m.goal ? 'got' : ''}><Ring v={m.at / m.goal}>{m.at >= m.goal ? <Icon n="ok" /> : `${Math.min(m.at, m.goal)}`}</Ring><span><b>{m.name}</b><small>{m.what}{m.at < m.goal && `, ${m.at} su ${m.goal}`}</small></span></li>)}</ul></section>
    </div>
  );
}
/** Le ultime cinque settimane, dal lunedì. */
export function Month({ set }: { set: Set<string> }) {
  const now = new Date(), back = (now.getDay() + 6) % 7 + 28, cells = Array.from({ length: 35 }, (_, i) => { const d = new Date(now); d.setDate(d.getDate() - back + i); return d; });
  return <div class="month">{['L', 'M', 'M', 'G', 'V', 'S', 'D'].map((d, i) => <small key={i}>{d}</small>)}{cells.map((d) => { const k = localDay(d), f = d > now && k !== localDay(now); return <i key={k} class={(set.has(k) ? 'on' : '') + (k === localDay(now) ? ' today' : '') + (f ? ' later' : '')} title={d.toLocaleDateString('it', { day: 'numeric', month: 'long' })}>{d.getDate()}</i>; })}</div>;
}
