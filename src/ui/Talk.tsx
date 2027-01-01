import { signal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { CAST } from '../core/cast';
import { drop, fits, HEAVY, mind, pause, think } from '../brain/local';
import { inClaude, SITE } from '../platform';
import { cast, mine, voice } from '../store';
import { hush, unlock } from './audio';
import { Bar, Icon } from './bits';
import { Avatar } from './Cast';
import { After, ChatBar, useChat, type Bubble } from './Chat';

const KEY = 'secondo.chat', START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const old = (): Bubble[] => { try { return (JSON.parse(localStorage.getItem(KEY) ?? '[]') as Bubble[]).slice(-40); } catch { return []; } };
const log = signal<Bubble[]>(old());
const keep = (f: (x: Bubble[]) => Bubble[]) => { log.value = f(log.value).slice(-40); try { localStorage.setItem(KEY, JSON.stringify(log.value.filter((b) => b.text !== '…'))); } catch { /* pazienza */ } };

/** Il cervello per le chiacchiere libere: si offre solo dove può girare davvero. */
function Mind() {
  const n = mind.value;
  if (inClaude) return null;
  if (n.s === 'ready') return <p class="soft">Ti risponde Gemma, un modello open che gira sulla tua scheda video. <button class="link" onClick={drop}>Toglilo e libera {String(HEAVY).replace('.', ',')} GB</button></p>;
  if (n.s === 'wake') return <p class="soft">Mi sveglio, ci vuole qualche secondo. Intanto puoi già scrivermi.</p>;
  if (n.s === 'get') return <div class="fetch"><p>Scarico il cervello: {Math.round(n.part * 100)}%. Puoi già scrivermi, ma lascia aperta la pagina.</p><Bar v={n.part * 100} /><button class="btn" onClick={pause}>Ferma</button></div>;
  if (fits.value) return <div class="offer">{n.s === 'error' ? <p><b>{n.why}</b></p> : <><b>Vuoi parlarmi liberamente?</b><p>Adesso rispondo alle domande di scacchi e a quelle su di te. Per chiacchierare di tutto scarico un modello open e gratuito ({String(HEAVY).replace('.', ',')} GB, una volta sola): gira sul tuo computer, senza account.</p></>}<button class="btn main" onClick={() => void think(true)}>{n.s === 'error' ? 'Riprova' : 'Scarica il cervello'}</button></div>;
  return <p class="soft">{location.protocol === 'file:' ? <>Per chiacchierare liberamente usa il sito dal computer: <a class="link" href={SITE}>apri Secondo</a>.</> : 'Su questo dispositivo rispondo alle domande di scacchi e a quelle su di te. Per chiacchierare di tutto apri il sito dal computer.'}</p>;
}

/** La chiacchierata, fuori dalle partite. */
export function Talk() {
  const chat = useChat(() => ({ fen: START, me: 'w', a: null, ply: 0, g: null, quiz: null, free: true }), { show: () => {}, line: () => {} }, { log: log.value, set: keep }), end = useRef<HTMLDivElement>(null), who = CAST[cast.value].name;
  useEffect(() => end.current?.scrollIntoView({ block: 'end' }), [log.value, chat.busy]);
  const tips = log.value.length ? [] : [...(mine.value.length ? ['Com’è andata l’ultima partita?', 'Quali sono i miei errori?'] : []), 'Come arrivo a mille?', 'Cosa faccio col Nero in apertura?'];
  return (
    <div class="talk">
      <header><Avatar who={cast.value} /><div><h1>{who}</h1><Mind /></div>
        <button class="round" aria-label={voice.value === 'on' ? 'Spegni la voce' : 'Accendi la voce'} aria-pressed={voice.value === 'on'} onClick={() => ((voice.value = voice.value === 'on' ? 'off' : 'on'), hush(), unlock())}><Icon n={voice.value === 'on' ? 'sound' : 'mute'} /></button>
        {log.value.length > 0 && <button class="round" aria-label="Cancella la conversazione" onClick={() => (chat.stop(), keep(() => []))}><Icon n="x" /></button>}</header>
      <div class="lines" aria-live="polite">
        {!log.value.length && <p class="coach">Ciao! Chiedimi quello che vuoi: aperture, finali, le tue partite, o perché perdi sempre col Nero.</p>}
        {log.value.map((b, i) => <p key={i} class={b.who}>{b.text === '…' ? 'Ci penso…' : b.text}<After b={b} ask={chat.ask} /></p>)}
        {chat.busy && log.value[log.value.length - 1]?.who === 'you' && <p class="coach">Ci penso…</p>}
        <div ref={end} />
      </div>
      <ChatBar chat={chat} tips={tips} />
    </div>
  );
}
