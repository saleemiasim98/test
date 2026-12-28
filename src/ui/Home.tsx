import { useState } from 'preact/hooks';
import { fenAt } from '../core/game';
import { light, myRating } from '../core/coach';
import { HABIT, note, type Demo } from '../core/words';
import { analyses, analyzeMany, batch, dueNow, go, habitsNow, inPreview, mine, moodNow, nick, openText, say, sync, syncing } from '../store';
import { inClaude } from '../platform';
import { Board } from './Board';
import { useDemo } from './Demo';
import { Climb } from './Coach';
import { day, Icon, Res, versus } from './bits';

const OPERA = `[White "Paul Morphy"]\n[Black "Duca di Brunswick e conte Isouard"]\n[Date "1858.11.02"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`;
const FINALE: Demo = { label: '', start: '4kb1r/p2r1ppp/4qn2/1B2p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 15', ucis: ['b5d7', 'f6d7', 'b3b8', 'd7b8', 'd1d8'], tone: 'good' };

export async function connect(name: string) {
  if (await sync(name.trim())) analyzeMany(mine.value.slice(0, 20).map((g) => g.id));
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

function Welcome() {
  const [n, setN] = useState(nick.value), d = useDemo(FINALE, 'w');
  const start = () => (n.trim() ? connect(n) : say('Scrivi il tuo nickname di chess.com.', true));
  return (
    <div class="welcome">
      <section>
        <h1>Rivedi le tue partite con qualcuno che ti spiega il perché</h1>
        <p class="lead">Negli scacchi il secondo è chi prepara e rivede le partite insieme a un campione. Questo è il tuo: ti fa vedere ogni errore sulla scacchiera, impara come giochi e ti allena su quello che ti serve.</p>
        {inClaude ? (
          <div class="nick">
            <label for="nick">Il tuo nickname di chess.com</label>
            <div><input id="nick" value={n} autocomplete="off" autocapitalize="off" spellcheck={false} onInput={(e) => (setN(e.currentTarget.value), (nick.value = e.currentTarget.value.trim()))} /></div>
            <small>Serve a sapere da che parte stavi. Dentro Claude chess.com non è raggiungibile: incolla il PGN qui sotto, anche tante partite insieme.</small>
          </div>
        ) : <div class="nick">
          <label for="nick">Il tuo nickname di chess.com</label>
          <div><input id="nick" value={n} autocomplete="off" autocapitalize="off" spellcheck={false} onInput={(e) => setN(e.currentTarget.value)} onKeyDown={(e) => e.key === 'Enter' && start()} /><button class="btn main" disabled={!!syncing.value} onClick={start}>{syncing.value ? 'Scarico…' : 'Scarica le partite'}</button></div>
          <small>Legge solo le partite pubbliche già finite. Niente password, e tutto resta su questo dispositivo.</small>
          {inPreview && <p class="ask">Questa è un'anteprima, e qui chess.com può essere bloccato. <strong>Scarica il file e aprilo nel browser con doppio clic.</strong></p>}
        </div>}
        <Paste open={!inClaude} />
        <button class="link" onClick={() => openText(OPERA)}>Non hai una partita? Prova con la più famosa della storia</button>
      </section>
      <section class="stage">
        <Board fen={d.fen} view="w" last={d.uci} label="Finale della partita dell’Opera, Parigi 1858" />
        <p class="caption">{d.at ? d.steps[d.at - 1].text : 'Parigi, 1858. Muove il Bianco.'}</p>
        {d.done && <button class="link" onClick={d.replay}>Rivedi</button>}
      </section>
    </div>
  );
}

function Today() {
  const m = moodNow.value, L = m ? light(m) : null, g = mine.value[0], a = analyses.value.get(g.id), h = habitsNow.value[0], due = dueNow.value.length;
  const todo = mine.value.filter((x) => !analyses.value.has(x.id)).length;
  return (
    <div class="page today">
      {L && (
        <section class={'signal ' + L.color}>
          <div class="lamps" aria-hidden="true"><i /><i /><i /></div>
          <div><p class="soft">Conviene giocare adesso?</p><h1>{L.title}</h1><p>{L.why}</p></div>
        </section>
      )}
      <div class="cols">
        <section class="lastgame">
          <h2>L'ultima partita</h2>
          <button class="cover" onClick={() => go('partita/' + g.id)}>
            <Board small view={g.me!} fen={a ? fenAt(a, a.plies.length) : '8/8/8/8/8/8/8/8 w - - 0 1'} last={a?.plies[a.plies.length - 1]?.uci} />
            <span><strong>{versus(g)}</strong> <Res g={g} /><br />{day(g.end)}{myRating(g) ? `, punteggio ${myRating(g)}` : ''}</span>
          </button>
          <button class="btn main" onClick={() => go('lezione/' + g.id)}><Icon n="talk" />Rivedila con l'istruttore</button>
          <button class="btn" onClick={() => go('partita/' + g.id)}>Guardala da solo</button>
        </section>
        <section>
          <h2>Prima di giocare</h2>
          {h ? <><p class="big">{HABIT[h.tag].ask}</p><p>Fattela a ogni mossa. È la domanda che ti avrebbe salvato {h.n === 1 ? 'una volta' : `${h.n} volte`} nelle ultime partite.</p>
            <button class="link" onClick={() => go(`partita/${h.refs[0].game}/${h.refs[0].ply}`)}>L'ultima volta: {note(analyses.value.get(h.refs[0].game)!, h.refs[0].ply, mine.value.find((x) => x.id === h.refs[0].game)!.me!).title}</button></>
            : <p>Analizza qualche partita e qui trovi la domanda che ti serve di più.</p>}
          <h2>Allenamento</h2>
          <p>{due ? <><strong>{due}</strong> {due === 1 ? 'tuo errore da rigiocare' : 'tuoi errori da rigiocare'}.</> : 'Nessun errore in sospeso: prova un giro di colpo d’occhio.'}</p>
          <button class="btn" onClick={() => go(due ? 'allenamento/errori' : 'allenamento')}>{due ? 'Allena gli errori' : 'Vai all’allenamento'}</button>
        </section>
        <section>
          {m && m.rating.length > 3 && <Climb m={m} />}
          <div class="row">{!inClaude && <button class="btn" disabled={!!syncing.value} onClick={() => connect(nick.value)}><Icon n="sync" />{syncing.value ?? 'Aggiorna le partite'}</button>}
            {todo > 0 && !batch.value && <button class="btn" onClick={() => analyzeMany(mine.value.slice(0, 60).filter((x) => !analyses.value.has(x.id)).slice(0, 20).map((x) => x.id))}>Analizza altre partite</button>}</div>
          <Paste open={false} />
        </section>
      </div>
    </div>
  );
}
