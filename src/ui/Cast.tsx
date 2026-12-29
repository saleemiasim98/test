import { useEffect, useRef, useState } from 'preact/hooks';
import { CAST, WHO, type Who } from '../core/cast';
import ginevra from '../faces/ginevra.svg?inline';
import lorenzo from '../faces/lorenzo.svg?inline';
import { inClaude } from '../platform';
import { cast, go, rate, voice } from '../store';
import { able, cancel, remove, wake, WEIGHT, zonos } from '../voice/zonos';
import { hush, natural, source, talking, unlock, utter } from './audio';
import { Bar } from './bits';

const FACE: Record<Who, string> = { ginevra, lorenzo };
/** Il ritratto di chi fa lezione. Quando parla il bordo si accende. */
export const Avatar = ({ who }: { who: Who }) => <span class={'av' + (talking.value === who ? ' on' : '') + (source() === 'zonos' ? '' : ' loop')}><img src={FACE[who]} alt="" /></span>;

/** Se le voci sono già state scaricate le sveglia, senza chiedere niente alla rete. */
export const rouse = () => { if (!inClaude && voice.value === 'on') void wake(false); };
const mb = (n: number) => Math.round(n / 1e6);
/** In Edge ci sono voci discrete senza scaricare niente: la via più leggera. */
const Edge = () => <p class="soft">{able.value === false ? 'Microsoft Edge' : 'Se non vuoi scaricare niente, Microsoft Edge'} ha già delle voci italiane gratis: {location.protocol === 'file:' ? 'clic destro su Secondo.html, «Apri con», Microsoft Edge' : 'apri questo indirizzo lì'}. <button class="link" onClick={() => go('info/dati')}>Porta di là anche i tuoi progressi</button></p>;
/** Scaricare le voci, o dire a che punto sono. Dentro Claude non si può: la voce la mette lui. */
export function Voices() {
  const n = zonos.value;
  if (inClaude) return <div class="offer"><b>Le voci migliori sono sul sito</b><p>Qui dentro Claude non lascia scaricare niente, quindi parlo con la voce sua. Per sentire quelle vere apri <a class="link" href="https://saleemiasim98.github.io/test/" target="_blank" rel="noopener">saleemiasim98.github.io/test</a>.</p></div>;
  if (n.s === 'ready') return <p class="soft">La voce gira sul tuo computer, senza connessione. <button class="link" onClick={remove}>Toglila e libera {mb(WEIGHT)} MB</button></p>;
  if (n.s === 'wake') return <p>Preparo la voce. Ci vuole qualche secondo…</p>;
  if (n.s === 'get') return <div class="fetch"><p>Scarico la voce: {mb(n.got)} di {mb(WEIGHT)} MB. Puoi usare tutto il resto intanto, ma lascia aperta questa pagina.</p><Bar v={(n.got / WEIGHT) * 100} /><button class="btn" onClick={cancel}>Ferma</button></div>;
  if (able.value === false) return natural.value ? null : <div class="offer"><b>Qui posso solo scrivere</b><p>Per parlare con una voce naturale serve una scheda video che questo browser non mette a disposizione.</p><Edge /></div>;
  return (
    <div class="offer">
      {n.s === 'error' ? <p><b>{n.why}</b> Quello che è già arrivato non si riscarica.</p> : <><b>Scarica la voce</b><p>Una volta sola ({mb(WEIGHT)} MB), gratis, e resta sul tuo computer. Dentro ci sono sia Ginevra sia Lorenzo.</p></>}
      <button class="btn main" onClick={() => (unlock(), void wake(true))}>{n.s === 'error' ? 'Riprova' : 'Scarica'}</button>
      {!natural.value && <Edge />}
    </div>
  );
}

/** Lei o lui. Chi scegli parla sempre, dappertutto. */
export function CastPicker() {
  const ctl = useRef<AbortController | null>(null), [busy, setBusy] = useState<Who | null>(null);
  useEffect(() => (rouse(), () => ctl.current?.abort()), []);
  const can = voice.value === 'on' && source() !== null;
  const choose = async (w: Who) => {
    cast.value = w;
    if (!can) return;
    unlock();
    ctl.current?.abort();
    const c = (ctl.current = new AbortController());
    setBusy(w);
    await utter({ by: w, text: CAST[w].sample }, c.signal);
    if (ctl.current === c) setBusy(null);
  };
  return (
    <div class="duo" role="radiogroup" aria-label="Chi ti fa lezione">
      {WHO.map((w) => (
        <button key={w} role="radio" aria-checked={cast.value === w} onClick={() => choose(w)}>
          <Avatar who={w} />
          <b>{CAST[w].name}</b>
          <small>{busy === w && talking.value !== w ? 'Un attimo…' : CAST[w].bio}</small>
        </button>
      ))}
    </div>
  );
}

export function VoiceSettings() {
  return (
    <div class="voice">
      <CastPicker />
      <Voices />
      <label>Velocità<input type="range" min="0.8" max="1.4" step="0.05" value={rate.value} onInput={(e) => (rate.value = e.currentTarget.value)} /></label>
      <div class="row"><button class="btn" aria-pressed={voice.value === 'on'} onClick={() => ((voice.value = voice.value === 'on' ? 'off' : 'on'), hush())}>{voice.value === 'on' ? 'Spegni la voce' : 'Accendi la voce'}</button></div>
    </div>
  );
}
