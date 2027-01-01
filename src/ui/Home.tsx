import { useRef, useState } from 'preact/hooks';
import { isSerious, moverOf } from '../core/game';
import { localDay } from '../core/progress';
import { LESSONS } from '../data/lessons';
import { CLASSICS } from '../data/masters';
import { light, myRating } from '../core/coach';
import { HABIT, type Demo } from '../core/words';
import { analyses, analyzeMany, batch, club, days, dueNow, go, habitsNow, mine, moodNow, nick, openText, route, sync, syncing, toast } from '../store';
import { inClaude, SITE } from '../platform';
import { Board } from './Board';
import { useDemo } from './Demo';
import { Climb } from './Coach';
import { lastOf } from './Games';
import { useDaily } from './Puzzles';
import { day, Icon, Res, versus } from './bits';

const OPERA = `[White "Paul Morphy"]\n[Black "Duca di Brunswick e conte Isouard"]\n[Date "1858.11.02"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`;
const FINALE: Demo = { label: '', start: '4kb1r/p2r1ppp/4qn2/1B2p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 15', ucis: ['b5d7', 'f6d7', 'b3b8', 'd7b8', 'd1d8'], tone: 'good' };

export async function connect(name: string): Promise<boolean> {
  if (!(await sync(name))) return false;
  if (route.value === 'collega') go('');
  void analyzeMany(mine.value.slice(0, 20).map((g) => g.id));
  return true;
}

export function Paste({ open = true }: { open?: boolean }) {
  const [t, setT] = useState('');
  const send = () => (openText(t), setT(''));
  return (
    <div class="paste">
      <label for="pgn">{open ? 'Oppure incolla una partita' : 'Incolla una partita'}</label>
      <textarea id="pgn" rows={3} value={t} placeholder="PGN, più PGN di fila, o il link di chess.com" onInput={(e) => setT(e.currentTarget.value)}
        onPaste={(e) => { const v = e.clipboardData?.getData('text') ?? ''; if (!t && v.length > 20) (e.preventDefault(), openText(v)); }} />
      {t && <button class="btn main" onClick={send}>Analizza</button>}
    </div>
  );
}

export function Home() {
  return nick.value && mine.value.length ? <Today /> : <Welcome />;
}

/** Il nickname come capita di scriverlo dal telefono: con la chiocciola, uno spazio in fondo, o il link al profilo. */
export const cleanNick = (s: string) => s.trim().replace(/^.*chess\.com\/(?:[a-z]{2}\/)?member\//i, '').replace(/[?#/].*$/, '').replace(/^@/, '').trim();
/** Nickname e conferma. Dentro Claude chess.com non si raggiunge: si salva il nome e si continua sul sito. */
function NickForm() {
  const [n, setN] = useState(nick.value), [err, setErr] = useState(''), [done, setDone] = useState(false), box = useRef<HTMLInputElement>(null), busy = !!syncing.value;
  const start = async () => {
    const name = cleanNick(n);
    if (busy) return;
    if (!/^[\w-]{2,30}$/.test(name)) return setErr(name ? 'Nel nickname ci sono solo lettere, numeri, trattini e _. Controlla come è scritto.' : 'Scrivi qui il tuo nickname di chess.com.');
    setN(name);
    setErr('');
    box.current?.blur(); // chiude la tastiera del telefono, che copre quello che succede
    if (inClaude) return (nick.value = name), setDone(true);
    if (!(await connect(name))) setErr(toast.value?.bad ? toast.value.text : 'Non ha funzionato. Riprova.'), (toast.value = null);
  };
  return (
    <div class="nick">
      <label for="nick">Il tuo nickname di chess.com</label>
      <div>
        <input id="nick" ref={box} value={n} autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck={false} enterkeyhint="go" aria-invalid={!!err} aria-describedby="nick-info"
          onInput={(e) => (setN(e.currentTarget.value), setErr(''), setDone(false))} onKeyDown={(e) => { if (e.key === 'Enter' || e.keyCode === 13) (e.preventDefault(), void start()); }} />
        {/* il primo tocco non deve servire solo a chiudere la tastiera */}
        <button type="button" class="btn main" disabled={busy} onMouseDown={(e) => e.preventDefault()} onClick={start}>{inClaude ? 'Conferma' : busy ? 'Scarico…' : 'Scarica le partite'}</button>
      </div>
      <div id="nick-info" role="status">
        {err ? <p class="wrong">{err}</p> : busy ? <p>{syncing.value}</p>
          : done ? <div class="offer"><b>Ciao {nick.value}</b><p>Qui dentro Claude non posso collegarmi a chess.com. Sul sito sì: aprilo e scarico subito le tue partite.</p><a class="btn main" href={SITE + '?nick=' + encodeURIComponent(nick.value)} target="_blank" rel="noopener">Apri il sito</a></div>
          : <small>{inClaude ? 'Qui dentro Claude chess.com non è raggiungibile: conferma e ti porto sul sito, oppure incolla il PGN qui sotto.' : 'Legge solo le partite pubbliche già finite. Niente password, e tutto resta su questo dispositivo.'}</small>}
      </div>
    </div>
  );
}

export function Welcome() {
  const d = useDemo(FINALE, 'w');
  return (
    <div class="welcome">
      <section>
        <h1>Rivedi le tue partite con qualcuno che ti spiega il perché</h1>
        <p class="lead">Negli scacchi il secondo è chi prepara e rivede le partite insieme a un campione. Questo è il tuo: ti fa vedere ogni errore sulla scacchiera, impara come giochi e ti allena su quello che ti serve.</p>
        <NickForm />
        <Paste open={!inClaude} />
        <p class="row"><button class="link" onClick={() => openText(OPERA)}>Prova con la partita più famosa della storia</button><button class="link" onClick={() => go('gioca')}>Oppure gioca subito</button></p>
      </section>
      <section class="stage">
        <Board fen={d.fen} view="w" last={d.uci} label="Finale della partita dell’Opera, Parigi 1858" />
        <p class="caption">{d.at ? d.steps[d.at - 1].text : 'Parigi, 1858. Muove il Bianco.'}</p>
        {d.done && <button class="link" onClick={d.replay}>Rivedi</button>}
      </section>
    </div>
  );
}

const hello = () => { const h = new Date().getHours(); return h < 5 ? 'Ancora sveglio' : h < 13 ? 'Buongiorno' : h < 18 ? 'Buon pomeriggio' : 'Buonasera'; };
function Today() {
  const m = moodNow.value, L = m ? light(m) : null, g = mine.value[0], a = analyses.value.get(g.id), h = habitsNow.value[0], due = dueNow.value.length, e = lastOf(g), d = useDaily(), k = club.value;
  const todo = mine.value.filter((x) => !analyses.value.has(x.id)).length, bad = a?.plies.filter((p, i) => moverOf(a, i) === g.me && isSerious(p.cls)).length;
  const next = LESSONS.find((l) => !k.lessons[l.id]), day0 = localDay(), did = k.days.includes(day0);
  const plan: [string, string, string, boolean][] = [
    ['problemi/giorno', 'Problema del giorno', 'Uno solo, con calma', d.done !== undefined],
    due ? ['allenamento/errori', 'Rigioca i tuoi errori', `${due} in attesa`, false] : ['problemi/percorso', 'Qualche problema', 'Dieci minuti bastano', did && k.pz.n > 0],
    next ? ['impara/lezione/' + next.id, next.name, 'Prossima lezione', false] : ['impara/maestri/' + CLASSICS[new Date().getDate() % CLASSICS.length].id, 'Una partita da maestro', 'Indovina le mosse', false],
  ];
  return (
    <div class="page today">
      <header class="head row-head"><div><p class="soft">{new Date().toLocaleDateString('it', { weekday: 'long', day: 'numeric', month: 'long' })}</p><h1>{hello()}</h1></div>
        <div class="row">{days.value > 0 && <button class="pill" onClick={() => go('istruttore/traguardi')}><Icon n="sun" />{days.value} {days.value === 1 ? 'giorno' : 'giorni'} di fila</button>}{!inClaude && <button class="btn" disabled={!!syncing.value} onClick={() => connect(nick.value)}><Icon n="sync" />{syncing.value ?? 'Aggiorna le partite'}</button>}</div></header>
      <div class="salon">
        <section class="card lastgame">
          <button class="thumb" aria-label="Apri l’ultima partita" onClick={() => go('partita/' + g.id)}><Board small view={g.me!} fen={e.fen} last={e.last} /></button>
          <div><small>L’ultima partita, {day(g.end)}</small><h2>{versus(g)}</h2><p><Res g={g} />{myRating(g) ? `, sei a ${myRating(g)} punti` : ''}</p>
            {a && <p class="soft">Precisione {Math.round(a.acc[g.me!])}%, {bad ? (bad === 1 ? 'un errore da capire' : `${bad} errori da capire`) : 'nessun errore grave'}.</p>}
            <button class="btn main" onClick={() => go('partita/' + g.id)}>Rivedi la partita</button><button class="link" onClick={() => go('partite')}>Tutte le partite</button></div>
        </section>
        <section class="card agenda"><small>Per oggi</small><ol>{plan.map(([to, t, w, ok]) => <li key={to}><button class={ok ? 'done' : ''} onClick={() => go(to)}><i>{ok && <Icon n="ok" />}</i><span><b>{t}</b><small>{w}</small></span><Icon n="next" /></button></li>)}</ol></section>
        {L && <section class={'card signal ' + L.color}><small>Conviene giocare adesso?</small><h2><i aria-hidden="true" />{L.title}</h2><p>{L.why}</p><button class="link" onClick={() => go('gioca')}>Gioca al circolo</button></section>}
        <section class="card question"><small>Prima di ogni mossa</small>{h ? <><h2>{HABIT[h.tag].ask}</h2><p class="soft">Ti avrebbe salvato {h.n === 1 ? 'una volta' : `${h.n} volte`} nelle ultime partite.</p>
          <button class="link" onClick={() => go(`partita/${h.refs[0].game}/${h.refs[0].ply}`)}>Rivedi l’ultima volta</button></> : <><h2>Cosa sta attaccando lui?</h2><p class="soft">Analizza qualche partita e qui trovi la domanda che ti serve di più.</p></>}</section>
        {m && m.rating.length > 3 && <section class="card"><Climb m={m} /></section>}
      </div>
      <div class="foot"><Paste open={false} />{todo > 0 && !batch.value && <button class="btn" onClick={() => analyzeMany(mine.value.slice(0, 60).filter((x) => !analyses.value.has(x.id)).slice(0, 20).map((x) => x.id))}>Analizza altre partite</button>}</div>
    </div>
  );
}
