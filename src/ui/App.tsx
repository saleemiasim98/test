import { useEffect, useState } from 'preact/hooks';
import { inClaude, tts } from '../platform';
import { batch, bundle, claudeVoice, dueNow, eraseAll, go, mine, nick, rate, ready, route, say, sound, stopBatch, theme, toast, voice, voiceName } from '../store';
import { hush, italian, speak } from './audio';
import { Coach } from './Coach';
import { Games } from './Games';
import { Home } from './Home';
import { PlayPage } from './Play';
import { Lesson } from './Lesson';
import { Review } from './Review';
import { Train } from './Train';

const TABS = [['', 'Oggi'], ['partite', 'Partite'], ['allenamento', 'Allenamento'], ['istruttore', 'Istruttore']];
export function App() {
  const r = route.value, top = r.split('/')[0], rest = r.slice(top.length + 1), tab = ['partita', 'gioca', 'lezione'].includes(top) ? 'partite' : top;
  const page = !ready.value ? null : top === 'partita' ? <Review id={rest} /> : top === 'lezione' ? <Lesson id={rest} /> : top === 'gioca' ? <PlayPage key={rest} path={rest} /> : top === 'partite' ? <Games /> : top === 'allenamento' ? <Train key={r} /> : top === 'istruttore' ? <Coach /> : top === 'info' ? <Info /> : <Home />;
  return (
    <>
      <header class="top">
        <a class="logo" href="#/">Secondo</a>
        <nav>{TABS.map(([k, n]) => <a key={k} href={'#/' + k} aria-current={tab === k ? 'page' : undefined}>{n}{k === 'allenamento' && dueNow.value.length > 0 && <sup>{Math.min(99, dueNow.value.length)}</sup>}</a>)}</nav>
        <a class="who" href="#/info">{nick.value || 'Impostazioni'}</a>
      </header>
      {batch.value && <div class="batch"><i style={{ width: (batch.value.done / batch.value.total) * 100 + '%' }} /><span>Analizzo {batch.value.done + 1} di {batch.value.total}. Puoi continuare a usare tutto.</span><button onClick={stopBatch}>Ferma</button></div>}
      <main>{page}</main>
      {toast.value && <div class={'toast' + (toast.value.bad ? ' bad' : '')} role="status"><span>{toast.value.text}</span><button aria-label="Chiudi" onClick={() => (toast.value = null)}>×</button></div>}
    </>
  );
}

function Info() {
  const [sure, setSure] = useState(false);
  return (
    <div class="page narrow">
      <h1>Impostazioni</h1>
      <h2>Aspetto</h2>
      <div class="row">{([['auto', 'Come il dispositivo'], ['dark', 'Scuro'], ['light', 'Chiaro']] as const).map(([k, n]) => <button key={k} class={'btn' + (theme.value === k ? ' main' : '')} onClick={() => (theme.value = k)}>{n}</button>)}</div>
      <h2>La voce dell'istruttore</h2>
      <Voice />
      <h2>Suono delle mosse</h2>
      <div class="row"><button class="btn" onClick={() => (sound.value = sound.value === 'on' ? 'off' : 'on')}>{sound.value === 'on' ? 'Spegni il suono' : 'Accendi il suono'}</button></div>
      <h2>Tastiera, durante la revisione</h2>
      <p>Frecce sinistra e destra per le mosse, freccia giù per il prossimo momento chiave, barra spaziatrice per il film, <kbd>L</kbd> per la lente, <kbd>F</kbd> per girare la scacchiera.</p>
      {!inClaude && mine.value.length > 0 && <><h2>Parlare con Claude</h2>
        <p>Nella versione dentro Claude l'istruttore risponde a qualsiasi domanda e ha una voce più naturale. Lì chess.com non è raggiungibile: copia le partite da qui e incollale di là, tutte insieme.</p>
        <div class="row"><button class="btn" onClick={() => navigator.clipboard.writeText(bundle()).then(() => say(`${Math.min(60, mine.value.length)} partite copiate: incollale nella versione dentro Claude`), () => say('Il browser non permette di copiare', true))}>Copia le ultime {Math.min(60, mine.value.length)} partite</button></div></>}
      <h2>I tuoi dati</h2>
      <p>Partite, analisi ed esercizi stanno solo in questo browser. Cambiando dispositivo basta reinserire il nickname.</p>
      <div class="row">{sure ? <><button class="btn danger" onClick={async () => { await eraseAll(); setSure(false); say('Dati cancellati'); go(''); }}>Sì, cancella tutto</button><button class="btn" onClick={() => setSure(false)}>Annulla</button></> : <button class="btn" onClick={() => setSure(true)}>Cambia nickname o cancella i dati</button>}</div>
      <h2>Come funziona</h2>
      <p>Le valutazioni sono di Stockfish 19, che gira qui dentro. Le spiegazioni sono calcolate sulla posizione: chi attacca chi, chi riprende, quali linee si aprono. La precisione usa la formula pubblica di Lichess, quindi può differire di qualche punto da quella di chess.com.</p>
      <p>Usami solo a partita finita: durante il gioco sarebbe un aiuto esterno, vietato dal regolamento.</p>
      <p class="soft">Stockfish e Stockfish.js: GPL-3.0. Pezzi di Colin M.L. Burnett. Nomi delle aperture dal database libero di Lichess. Secondo non è collegato a chess.com.</p>
    </div>
  );
}

const TONES = [['', 'Quella che usi con Claude'], ['buttery', 'Morbida'], ['airy', 'Leggera'], ['glassy', 'Limpida'], ['rounded', 'Piena']];
function Voice() {
  const [xs, setXs] = useState(italian());
  useEffect(() => {
    const f = () => setTimeout(() => setXs(italian()), 50);
    speechSynthesis?.addEventListener?.('voiceschanged', f);
    f();
    return () => speechSynthesis?.removeEventListener?.('voiceschanged', f);
  }, []);
  const test = () => (hush(), speak('Mossa 11, fermo qui. In partita hai preso con Dxh8. Domanda: chi riprende?', new AbortController().signal));
  if (tts.value) return (
    <div class="voice">
      <div class="row"><button class="btn" aria-pressed={voice.value === 'on'} onClick={() => (voice.value = voice.value === 'on' ? 'off' : 'on')}>{voice.value === 'on' ? 'Spegni la voce' : 'Accendi la voce'}</button><button class="btn" disabled={voice.value === 'off'} onClick={test}>Fammi sentire</button></div>
      <label>Voce<select value={claudeVoice.value} onChange={(e) => (claudeVoice.value = e.currentTarget.value)}>{TONES.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
      <label>Velocità<input type="range" min="0.8" max="1.4" step="0.05" value={rate.value} onInput={(e) => (rate.value = e.currentTarget.value)} /></label>
    </div>
  );
  if (!xs.length) return <p>Questo browser non ha voci italiane: l'istruttore parla solo per iscritto. Con Microsoft Edge su Windows ne trovi di molto naturali, senza installare niente.</p>;
  return (
    <div class="voice">
      <div class="row"><button class="btn" aria-pressed={voice.value === 'on'} onClick={() => (voice.value = voice.value === 'on' ? 'off' : 'on')}>{voice.value === 'on' ? 'Spegni la voce' : 'Accendi la voce'}</button><button class="btn" disabled={voice.value === 'off'} onClick={test}>Fammi sentire</button></div>
      <label>Voce<select value={voiceName.value || xs[0].name} onChange={(e) => (voiceName.value = e.currentTarget.value)}>{xs.map((v) => <option key={v.name} value={v.name}>{v.name.replace(/Microsoft |Online |\(Natural\)|- Italian \(Italy\)/g, '').trim() + (/natural/i.test(v.name) ? ', naturale' : '')}</option>)}</select></label>
      <label>Velocità<input type="range" min="0.8" max="1.4" step="0.05" value={rate.value} onInput={(e) => (rate.value = e.currentTarget.value)} /></label>
    </div>
  );
}
