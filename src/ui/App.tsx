import { useEffect, useRef, useState } from 'preact/hooks';
import { inClaude } from '../platform';
import { batch, bundle, cast, dueNow, eraseAll, go, mine, nick, pack, ready, route, say, sound, stopBatch, theme, toast, unpackAll } from '../store';
import { fresh } from '../update';
import { VoiceSettings } from './Cast';
import { CAST } from '../core/cast';
import { Icon } from './bits';
import { Games } from './Games';
import { Home, Welcome } from './Home';
import { Lab } from './Lab';
import { Learn } from './Learn';
import { Looks } from './parts';
import { PlayPage } from './Play';
import { Progress } from './Progress';
import { Puzzles } from './Puzzles';
import { Clock, PlayHub, Table } from './Table';
import { Review } from './Review';
import { Talk } from './Talk';
import { Avatar } from './Cast';
import { Train } from './Train';

const TABS: [string, string, string][] = [['', 'Oggi', 'oggi'], ['parla', 'Istruttore', 'talk'], ['gioca', 'Gioca', 'gioca'], ['problemi', 'Problemi', 'problemi'], ['impara', 'Impara', 'impara'], ['partite', 'Partite', 'partite'], ['analisi', 'Analisi', 'analisi'], ['istruttore', 'Progressi', 'progressi']];
/** Sul telefono stanno in basso queste quattro, il resto sotto «Altro». */
const THUMB = ['', 'partite', 'gioca', 'problemi'];
export function App() {
  const r = route.value, [top, sub, arg] = r.split('/'), rest = r.slice(top.length + 1), [more, setMore] = useState(false), due = dueNow.value.length;
  const tab = top === 'partita' || top === 'lezione' ? 'partite' : top === 'allenamento' ? (sub === 'chiudi' ? 'impara' : 'problemi') : top === 'collega' ? '' : top;
  // una pagina tenuta fuori dalla partita in corso: «gioca/ID/mossa/lato» riparte da una partita vecchia
  const page = !ready.value ? null
    : top === 'partita' || top === 'lezione' ? <Review id={rest} />
    : top === 'gioca' ? (sub === 'tavolo' ? <Table /> : sub === 'orologio' ? <Clock /> : arg ? <PlayPage key={rest} path={rest} /> : <PlayHub />)
    : top === 'problemi' ? <Puzzles key={r} sub={sub} arg={arg} />
    : top === 'allenamento' ? (sub ? <Train key={r} /> : <Puzzles />)
    : top === 'impara' ? <Learn key={r} sub={sub} arg={arg} />
    : top === 'analisi' ? <Lab /> : top === 'partite' ? <Games />
    : top === 'istruttore' ? <Progress sub={sub} /> : top === 'info' ? <Info /> : top === 'parla' ? <Talk /> : top === 'collega' ? <Welcome /> : <Home />;
  const item = ([k, n, ic]: [string, string, string], cls = '') => <a key={k} class={cls} href={'#/' + k} aria-current={tab === k ? 'page' : undefined} onClick={() => setMore(false)}><Icon n={ic} /><span>{n}</span>{k === 'problemi' && due > 0 && <sup>{Math.min(99, due)}</sup>}</a>;
  return (
    <div class="app">
      <aside class="rail">
        <a class="logo" href="#/"><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 5l4 7h8l-4 8 4 14H8l4-14-4-8h8z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" /></svg><span>Secondo</span></a>
        <nav aria-label="Pagine">{TABS.map((t) => item(t, THUMB.includes(t[0]) ? '' : 'wide-only'))}
          <button class="thumb-only" aria-expanded={more} aria-current={!THUMB.includes(tab) && !more ? 'page' : undefined} onClick={() => setMore(!more)}><Icon n="altro" /><span>Altro</span></button></nav>
        <a class="who" href="#/info" aria-current={top === 'info' ? 'page' : undefined}><Icon n="gear" /><span>{nick.value || 'Impostazioni'}</span></a>
      </aside>
      {more && <div class="more" onClick={() => setMore(false)}><div onClick={(e) => e.stopPropagation()}>{TABS.filter((t) => !THUMB.includes(t[0])).map((t) => item(t))}{item(['info', 'Impostazioni', 'gear'])}</div></div>}
      <div class="view">
        {batch.value && <div class="batch"><i style={{ width: (batch.value.done / batch.value.total) * 100 + '%' }} /><span>Analizzo {batch.value.done + 1} di {batch.value.total}. Puoi continuare a usare tutto.</span><button onClick={stopBatch}>Ferma</button></div>}
        <main>{page}</main>
      </div>
      {ready.value && !['parla', 'partita', 'lezione', 'gioca', 'analisi', 'allenamento', 'problemi'].includes(top) && <a class="callme" href="#/parla" aria-label={'Parla con ' + CAST[cast.value].name}><Avatar who={cast.value} /><span>Chiedi a {CAST[cast.value].name}</span></a>}
      {fresh.value && !toast.value && <div class="toast" role="status"><span>C'è una versione nuova.</span><button onClick={() => location.reload()}>Aggiorna</button></div>}
      {toast.value && <div class={'toast' + (toast.value.bad ? ' bad' : '')} role="status"><span>{toast.value.text}</span><button aria-label="Chiudi" onClick={() => (toast.value = null)}>×</button></div>}
    </div>
  );
}

function Info() {
  const [sure, setSure] = useState(false), pick = useRef<HTMLInputElement>(null);
  useEffect(() => { if (route.value === 'info/dati') document.getElementById('dati')?.scrollIntoView(); }, []);
  return (
    <div class="page narrow prefs">
      <h1>Impostazioni</h1>
      <h2>Aspetto</h2>
      <div class="row">{([['auto', 'Come il dispositivo'], ['dark', 'Scuro'], ['light', 'Chiaro']] as const).map(([k, n]) => <button key={k} class={'btn' + (theme.value === k ? ' main' : '')} onClick={() => (theme.value = k)}>{n}</button>)}</div>
      <Looks />
      <h2>Chi ti fa lezione</h2>
      <VoiceSettings />
      <h2>Suono delle mosse</h2>
      <div class="row"><button class="btn" onClick={() => (sound.value = sound.value === 'on' ? 'off' : 'on')}>{sound.value === 'on' ? 'Spegni il suono' : 'Accendi il suono'}</button></div>
      <h2>Tastiera, durante la revisione</h2>
      <p>Frecce sinistra e destra per le mosse, freccia giù o Invio per il prossimo momento chiave, barra spaziatrice per far andare la partita da sola, <kbd>F</kbd> per girare la scacchiera. Col tasto destro disegni frecce e cerchi.</p>
      {!inClaude && mine.value.length > 0 && <><h2>Parlare con Claude</h2>
        <p>Nella versione dentro Claude l'istruttore risponde a qualsiasi domanda. Lì chess.com non è raggiungibile: copia le partite da qui e incollale di là, tutte insieme.</p>
        <div class="row"><button class="btn" onClick={() => navigator.clipboard.writeText(bundle()).then(() => say(`${Math.min(60, mine.value.length)} partite copiate: incollale nella versione dentro Claude`), () => say('Il browser non permette di copiare', true))}>Copia le ultime {Math.min(60, mine.value.length)} partite</button></div></>}
      <h2 id="dati">I tuoi dati</h2>
      <p>Partite, analisi ed esercizi stanno solo in questo browser. Per passare a un altro browser o dispositivo, salva tutto in un file e caricalo di là.</p>
      {!inClaude && <div class="row"><button class="btn" onClick={async () => { const a = document.createElement('a'); a.href = URL.createObjectURL(await pack()); a.download = 'secondo-dati.json'; a.click(); say('File salvato fra i download'); }}>Salva tutto in un file</button><button class="btn" onClick={() => pick.current?.click()}>Carica un file</button>
        <input ref={pick} type="file" accept=".json,application/json" hidden onChange={async (e) => { const f = e.currentTarget.files?.[0]; if (!f) return; try { await unpackAll(f); location.reload(); } catch (x) { say('Quel file non va bene: ' + (x as Error).message, true); } }} /></div>}
      <div class="row">{sure ? <><button class="btn danger" onClick={async () => { await eraseAll(); setSure(false); say('Dati cancellati'); go(''); }}>Sì, cancella tutto</button><button class="btn" onClick={() => setSure(false)}>Annulla</button></> : <button class="btn" onClick={() => setSure(true)}>Cambia nickname o cancella i dati</button>}</div>
      <h2>Come funziona</h2>
      <p>Le valutazioni sono di Stockfish 19, che gira qui dentro. Le spiegazioni sono calcolate sulla posizione: chi attacca chi, chi riprende, quali linee si aprono. La precisione usa la formula pubblica di Lichess, quindi può differire di qualche punto da quella di chess.com.</p>
      <p>Usami solo a partita finita: durante il gioco sarebbe un aiuto esterno, vietato dal regolamento.</p>
      <p class="soft">Stockfish e Stockfish.js: GPL-3.0. Voci: ZONOS3-Mini di Zyphra (pesi Apache 2.0, codice MIT). Chat: Gemma 4 di Google con WebLLM (Apache 2.0). Pezzi: Merida di Armando Hernandez Marroquin e classici di Colin M.L. Burnett. Problemi e nomi delle aperture dalle raccolte libere di Lichess. Caratteri Bodoni Moda e Hanken Grotesk, licenza OFL. Secondo non è collegato a chess.com.</p>
    </div>
  );
}
