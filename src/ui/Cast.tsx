import { useEffect, useRef, useState } from 'preact/hooks';
import { CAST, WHO, type Choice, type Who } from '../core/cast';
import { inClaude } from '../platform';
import type { Mood } from '../core/voices';
import { RECIPES } from '../core/voices';
import { bases, cast, go, moods, picks, rate, voice } from '../store';
import { BASES } from '../voice/bases';
import { ARCHIVE } from '../voice/files';
import { cancel, neural, remove, TOTAL, unpack, wake } from '../voice/neural';
import * as z from '../voice/zonos';
import { browserVoice, hush, natural, source, talking, unlock, utter } from './audio';
import { Bar } from './bits';

const DARK = '#241a38';
const Eyes = ({ x, y, r = 3, gap }: { x: number; y: number; r?: number; gap: number }) => <g class="eyes" style={{ transformOrigin: `${x}px ${y}px` }}><circle cx={x - gap} cy={y} r={r} /><circle cx={x + gap} cy={y} r={r} /></g>;
const Mouth = ({ y, w = 6 }: { y: number; w?: number }) => <ellipse class="lips" cx="32" cy={y} rx={w} ry="5.5" style={{ transformOrigin: `32px ${y - 1}px` }} />;
const ART: Record<Who, { bg: string; art: preact.JSX.Element }> = {
  viola: { bg: '#9a8bb5', art: <><path d="M12 12l13 9h14l13-9 1 21c0 12-11 21-21 25C22 54 11 45 11 33z" fill="#f0883e" /><path d="M16 18l6 6-5 5zM48 18l-6 6 5 5z" fill={DARK} /><path d="M11 34c8-1 15 4 21 12 6-8 13-13 21-12 0 12-11 20-21 24-10-4-21-12-21-24z" fill="#fff4e6" /><Eyes x={32} y={33} gap={9} /><path d="M28 44h8l-4 4z" fill={DARK} /><Mouth y={52} w={4} /></> },
  bruma: { bg: '#88a6ab', art: <><circle cx="41" cy="33" r="17" fill="#c98fb0" /><path d="M41 33m0-1a4 4 0 11-5 4 9 9 0 119 6 13 13 0 01-15-13" fill="none" stroke="#8d5379" stroke-width="3.4" stroke-linecap="round" /><path d="M8 54c-1-8 1-12 3-17 1-5 3-8 8-8s9 4 9 10c0 5 5 8 12 8h12c4 0 5 7 1 7z" fill="#f3e3c3" /><path d="M14 31l-3-12M23 31l4-12" stroke="#f3e3c3" stroke-width="3" stroke-linecap="round" /><circle cx="11" cy="18" r="4" fill="#fff" /><circle cx="27" cy="18" r="4" fill="#fff" /><path d="M7 18h8M23 18h8" stroke={DARK} stroke-width="2.4" stroke-linecap="round" /><ellipse class="lips" cx="18" cy="41" rx="4" ry="4.5" style={{ transformOrigin: '18px 40px' }} /></> },
  pepe: { bg: '#dcc78f', art: <><path d="M9 28c-6-5-6-13 0-17l3 6 5-5c4 6 1 13-5 16zM55 28c6-5 6-13 0-17l-3 6-5-5c-4 6-1 13 5 16z" fill="#d8433b" /><path d="M11 27l6 10M53 27l-6 10M14 50l-7 5M18 54l-5 6M50 50l7 5M46 54l5 6" stroke="#d8433b" stroke-width="4" stroke-linecap="round" /><ellipse cx="32" cy="43" rx="20" ry="14" fill="#ee5a4c" /><path d="M25 32v-8M39 32v-8" stroke="#ee5a4c" stroke-width="4" /><circle cx="25" cy="22" r="6" fill="#fff" /><circle cx="39" cy="22" r="6" fill="#fff" /><Eyes x={32} y={22} gap={6} /><Mouth y={46} w={8} /></> },
  ottone: { bg: '#7f97b3', art: <><path d="M13 9l11 7h16l11-7c3 8 3 15 3 24 0 15-9 25-22 25S10 48 10 33c0-9 0-16 3-24z" fill="#8f6f4e" /><path d="M20 46c4 7 20 7 24 0 0 8-6 12-12 12s-12-4-12-12z" fill="#c9a97f" /><circle cx="23" cy="29" r="10" fill="#fff4e6" /><circle cx="41" cy="29" r="10" fill="#fff4e6" /><Eyes x={32} y={29} gap={9} r={4} /><g fill="none" stroke="#ffc94a" stroke-width="2.4"><circle cx="23" cy="29" r="10" /><circle cx="41" cy="29" r="10" /></g><path d="M13 20l15 5M51 20l-15 5" stroke="#5d452e" stroke-width="3.6" stroke-linecap="round" /><path class="beak" d="M27 38h10l-5 6z" fill="#f0a93e" /><Mouth y={45} w={4} /></> },
  olmo: { bg: '#97ae93', art: <><circle cx="15" cy="17" r="8" fill="#7a5238" /><circle cx="49" cy="17" r="8" fill="#7a5238" /><circle cx="15" cy="17" r="4" fill="#c69a78" /><circle cx="49" cy="17" r="4" fill="#c69a78" /><ellipse cx="32" cy="33" rx="22" ry="21" fill="#8f6244" /><ellipse cx="32" cy="42" rx="13" ry="11" fill="#dcb795" /><Eyes x={32} y={29} gap={9} r={2.8} /><path d="M18 24c3-3 6-3 9-1M46 24c-3-3-6-3-9-1" stroke="#e9e1da" stroke-width="3" stroke-linecap="round" fill="none" /><ellipse cx="32" cy="37" rx="5" ry="3.4" fill={DARK} /><Mouth y={47} w={6} /></> },
};
/** Il volto di un personaggio. Quando parla muove la bocca. */
export function Avatar({ who, small }: { who: Who; small?: boolean }) {
  const a = ART[who];
  return <span class={'av' + (small ? ' small' : '') + (talking.value === who ? ' on' : '') + (['neural', 'zonos'].includes(source() ?? '') ? '' : ' loop')} style={{ background: a.bg }}><svg viewBox="0 0 64 64" aria-hidden="true">{a.art}</svg></span>;
}

/** Se le voci sono già state scaricate le sveglia, senza chiedere niente alla rete. */
export const rouse = async () => {
  if (inClaude || voice.value !== 'on') return;
  await z.wake(false);
  if (['none', 'error'].includes(z.zonos.value.s)) void wake(false);
};
const mb = (n: number) => Math.round(n / 1e6);
/** In Edge ci sono voci discrete senza scaricare niente: la via più leggera. */
const Edge = () => <p class="soft">Se non vuoi scaricare niente, Microsoft Edge ha già delle voci italiane gratis: {inClaude ? 'apri questa pagina lì' : location.protocol === 'file:' ? 'clic destro su Secondo.html, «Apri con», Microsoft Edge' : 'apri questo indirizzo lì'}.{!inClaude && <> <button class="link" onClick={() => go('info/dati')}>Porta di là anche i tuoi progressi</button></>}</p>;
/** Scaricare le voci, o dire a che punto sono. Dentro Claude non si può: la voce la mette lui. */
export function Voices() {
  const n = z.zonos.value;
  if (inClaude) return natural.value.length ? null : <div class="offer"><b>Le voci nuove sono nel file Secondo.html</b><p>Qui dentro Claude non lascia scaricare niente, quindi parlo con la voce sua. Apri il file sul computer e troverai quelle dei personaggi.</p></div>;
  if (n.s === 'ready') return <p class="soft">Le voci girano sulla tua scheda video, senza connessione. <button class="link" onClick={z.remove}>Toglile e libera {mb(z.WEIGHT)} MB</button></p>;
  if (n.s === 'wake') return <p>Sveglio la compagnia. Ci vuole qualche secondo…</p>;
  if (n.s === 'get') return <div class="fetch"><p>Scarico le voci: {mb(n.got)} di {mb(z.WEIGHT)} MB. Puoi usare tutto il resto intanto, ma lascia aperta questa pagina.</p><Bar v={(n.got / z.WEIGHT) * 100} /><button class="btn" onClick={z.cancel}>Ferma</button></div>;
  if (z.able.value === false) return <Small />;
  return (
    <div class="offer">
      {n.s === 'error' ? <p><b>{n.why}</b> Quello che è già arrivato non si riscarica.</p> : <><b>Dai una voce vera ai personaggi</b><p>Si scaricano una volta sola ({mb(z.WEIGHT)} MB), sono gratis e restano sul tuo computer. Ognuno ha già la sua, regolata.</p></>}
      <button class="btn main" onClick={() => (unlock(), void z.wake(true))}>{n.s === 'error' ? 'Riprova' : 'Scarica le voci'}</button>
      {!natural.value.length && <Edge />}
    </div>
  );
}
/** Dove la scheda video non basta: le voci piccole, che girano sul processore. */
function Small() {
  const n = neural.value, pick = useRef<HTMLInputElement>(null);
  if (natural.value.length) return null;
  if (n.s === 'ready') return <p class="soft">Uso le voci piccole scaricate su questo dispositivo. <button class="link" onClick={remove}>Toglile e libera {mb(TOTAL)} MB</button></p>;
  if (n.s === 'wake') return <p>Sveglio la compagnia…</p>;
  if (n.s === 'open') return <div class="fetch"><p>Apro l'archivio. Ci vuole meno di un minuto.</p><Bar v={n.part * 100} /></div>;
  if (n.s === 'get') return <div class="fetch"><p>Scarico le voci: {mb(n.got)} di {mb(TOTAL)} MB. Puoi usare tutto il resto intanto.</p><Bar v={(n.got / TOTAL) * 100} /><button class="btn" onClick={cancel}>Ferma</button></div>;
  return (
    <div class="offer">
      {n.s === 'error' ? <p><b>{n.why}</b> Riprova, quello che è già arrivato non si riscarica.</p> : <><b>Qui posso usare solo le voci piccole</b><p>Quelle migliori hanno bisogno di una scheda video che questo browser non mette a disposizione. Queste pesano {mb(TOTAL)} MB e sono meno naturali.</p></>}
      <button class="btn" onClick={() => (unlock(), wake(true))}>{n.s === 'error' ? 'Riprova' : 'Scarica le voci'}</button>
      {n.s === 'error' && <p class="soft">Se non va nemmeno così, fallo a mano: <a class="link" href={ARCHIVE}>scarica questo archivio</a> (129 MB) e poi <button class="link" onClick={() => pick.current?.click()}>sceglilo qui</button>, senza aprirlo.</p>}
      <input ref={pick} type="file" accept=".bz2,.tar,application/x-bzip2" hidden onChange={(e) => { const f = e.currentTarget.files?.[0]; if (f) unpack(f); }} />
      <Edge />
    </div>
  );
}

/** Scegliere con chi fare lezione, ascoltandoli. */
export function CastPicker() {
  const ctl = useRef<AbortController | null>(null), [busy, setBusy] = useState<Who | null>(null);
  useEffect(() => (void rouse(), () => (ctl.current?.abort(), hush())), []);
  const hear = async (w: Who) => {
    unlock();
    ctl.current?.abort();
    hush();
    const c = (ctl.current = new AbortController());
    setBusy(w);
    await utter({ by: w, scene: 'chat', text: CAST[w].sample }, c.signal);
    if (ctl.current === c) setBusy(null);
  };
  const from = source(), can = voice.value === 'on' && from !== null;
  const Card = ({ k, name, bio }: { k: Choice; name: string; bio: string }) => (
    <li class={cast.value === k ? 'sel' : ''}>
      <button aria-pressed={cast.value === k} onClick={() => { cast.value = k; if (k !== 'tutti' && can) hear(k); }}>
        {k === 'tutti' ? <span class="trio">{(['bruma', 'viola', 'pepe'] as Who[]).map((w) => <Avatar key={w} who={w} small />)}</span> : <Avatar who={k} />}
        <span><b>{name}</b><small>{bio}</small></span>
      </button>
      {k !== 'tutti' && can && <div class="tune">
      <button class="btn" aria-label={'Ascolta ' + name} onClick={() => hear(k)}>{busy === k && talking.value !== k ? 'Arriva…' : 'Ascolta'}</button>
      {from === 'zonos' && <>
        <select aria-label={'Tono di ' + name} value={moods.value[k] ?? 'giusta'} onChange={(e) => { moods.value = { ...moods.value, [k]: e.currentTarget.value as Mood }; hear(k); }}>
          <option value="calma">Più calmo</option><option value="giusta">Tono normale</option><option value="vivace">Più vivace</option>
        </select>
        <select aria-label={'Voce di ' + name} value={bases.value[k] ?? RECIPES[k].base} onChange={(e) => { bases.value = { ...bases.value, [k]: e.currentTarget.value }; hear(k); }}>
          <optgroup label="Italiane">{BASES.filter((v) => v.it).map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</optgroup>
          <optgroup label="Straniere, forse con accento">{BASES.filter((v) => !v.it).map((v) => <option key={v.id} value={v.id}>{v.name}, {v.what}</option>)}</optgroup>
        </select>
      </>}
      {from === 'browser' && natural.value.length > 1 && <select aria-label={'Voce di ' + name} value={browserVoice(k)?.name} onChange={(e) => { picks.value = { ...picks.value, [k]: e.currentTarget.value }; hear(k); }}>
        <optgroup label="Italiane">{natural.value.filter((v) => v.it).map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</optgroup>
        {natural.value.some((v) => !v.it) && <optgroup label="Straniere, con accento">{natural.value.filter((v) => !v.it).map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</optgroup>}
      </select>}
      </div>}
    </li>
  );
  return (
    <ul class="cast">
      <Card k="tutti" name="Tutta la compagnia" bio="Si danno il cambio: Bruma quando va male, Pepe quando fai una bella mossa, Ottone sugli errori che ripeti." />
      {WHO.map((w) => <Card key={w} k={w} name={`${CAST[w].name}, ${CAST[w].what}`} bio={CAST[w].bio} />)}
    </ul>
  );
}

export function VoiceSettings() {
  return (
    <div class="voice">
      <Voices />
      <CastPicker />
      {source() === 'browser' && <p class="soft">Uso le voci naturali di questo browser. Serve la connessione. Per ogni personaggio puoi scegliere quella che preferisci.</p>}
      <label>Velocità<input type="range" min="0.8" max="1.4" step="0.05" value={rate.value} onInput={(e) => (rate.value = e.currentTarget.value)} /></label>
      <div class="row"><button class="btn" aria-pressed={voice.value === 'on'} onClick={() => ((voice.value = voice.value === 'on' ? 'off' : 'on'), hush())}>{voice.value === 'on' ? 'Spegni la voce' : 'Accendi la voce'}</button></div>
      {source() === 'claude' && <p class="soft">Dentro Claude le voci disponibili sono quattro: Ottone e Olmo hanno la stessa, con un passo diverso.</p>}
    </div>
  );
}
