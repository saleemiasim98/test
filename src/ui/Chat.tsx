import { Chess } from 'chess.js';
import { useEffect, useRef, useState } from 'preact/hooks';
import { sqIdx } from '../core/board';
import { answer, facts, handoff, PERSONA, type ChatCtx } from '../core/chat';
import { getLive } from '../core/engine';
import { analyze } from '../core/game';
import { evText, note, sayMove, type Shape } from '../core/words';
import { brain, ear, inClaude, type Msg, type Tool } from '../platform';
import { cast, goal, habitsNow, moodNow, profileNow, say as toast } from '../store';
import { CAST, whoFor, type Who } from '../core/cast';
import { hush, speak, unlock } from './audio';
import { Icon } from './bits';

export type Bubble = { who: 'coach' | 'you'; text: string; more?: string; by?: Who };
type Here = Pick<ChatCtx, 'fen' | 'me' | 'a' | 'ply' | 'g' | 'quiz'>;
type Hands = { show: (s: Shape[]) => void; line: (fen: string, ucis: string[]) => void };

/** La conversazione. `here` dice dove siamo sulla scacchiera, `hands` permette di disegnarci sopra. */
export function useChat(here: () => Here, hands: Hands, log0?: { log: Bubble[]; set: (f: (x: Bubble[]) => Bubble[]) => void }) {
  const [own, setOwn] = useState<Bubble[]>([]), log = log0?.log ?? own, set = log0?.set ?? setOwn;
  const [busy, setBusy] = useState(false), ctl = useRef<AbortController | null>(null), hist = useRef<Msg[]>([]);
  useEffect(() => () => ctl.current?.abort(), []);
  const stop = () => (ctl.current?.abort(), hush());

  const ask = async (q: string) => {
    q = q.trim();
    if (!q || busy) return;
    stop();
    unlock();
    const by = whoFor(cast.value, 'chat');
    const c = (ctl.current = new AbortController()), x: ChatCtx = { ...here(), eng: getLive(), habits: habitsNow.value, mood: moodNow.value, profile: profileNow.value, goal: +goal.value };
    set((l) => [...l, { who: 'you', text: q }]);
    setBusy(true);
    let text = '';
    try {
      const local = await answer(q, x);
      if (c.signal.aborted) return;
      if (local) {
        text = local.text;
        if (local.shapes?.length) hands.show(local.shapes);
        set((l) => [...l, { who: 'coach', by, text }]);
      } else if (brain.value) {
        set((l) => [...l, { who: 'coach', by, text: '…' }]);
        const put = (t: string) => set((l) => [...l.slice(0, -1), { who: 'coach', by, text: t }]);
        const r = await brain.value(
          [...hist.current.slice(-8), { role: 'user', content: `${PERSONA}\n${CAST[by].persona}\n\nFATTI\n${await facts(x)}\n\nDOMANDA: ${q}` }],
          { onText: ({ text: t }) => put(t), signal: c.signal, tools: tools(x, hands), modelTier: 'default', cache: false },
        );
        text = r.text.trim();
        put(text);
      } else {
        text = 'Questa è una domanda da farmi con calma, e qui da solo non so risponderti bene. Posso passarla a Claude con la posizione già dentro.';
        const more = await handoff(q, x);
        set((l) => [...l, { who: 'coach', by, text, more }]);
      }
      hist.current.push({ role: 'user', content: q }, { role: 'assistant', content: text });
    } catch (e) {
      if (c.signal.aborted) return;
      const code = (e as { code?: string }).code;
      text = code === 'not_granted' ? 'Per rispondere a questa mi serve il tuo permesso di chiedere a Claude. Le domande sulla posizione invece le risolvo da solo.' : code === 'rate_limited' ? 'Abbiamo parlato tanto: per un po’ posso rispondere solo sulla posizione.' : 'Mi sono perso, riprova a chiedermelo.';
      set((l) => [...(l[l.length - 1]?.text === '…' ? l.slice(0, -1) : l), { who: 'coach', by, text }]);
    } finally {
      setBusy(false);
    }
    if (!c.signal.aborted) await speak(text, c.signal);
  };
  return { log, busy, ask, stop };
}

function tools(x: ChatCtx, hands: Hands): Tool[] {
  const read = (m: string) => {
    const c = new Chess(x.fen);
    try { return c.move(m); } catch { /* forse è UCI */ }
    return c.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] ?? 'q' });
  };
  const sq = (s: unknown) => typeof s === 'string' && /^[a-h][1-8]$/.test(s);
  return [
    {
      name: 'valuta_mossa', description: 'Prova una mossa dalla posizione attuale con Stockfish. Restituisce se è buona, perché, e la risposta migliore.',
      inputSchema: { type: 'object', properties: { mossa: { type: 'string', description: 'In inglese SAN (Nf3, exd5, O-O) oppure UCI (g1f3)' } }, required: ['mossa'] },
      execute: async ({ mossa }: { mossa: string }) => {
        let m;
        try { m = read(String(mossa)); } catch { return { legale: false, nota: 'Mossa non legale in questa posizione.' }; }
        const a = await analyze({ id: 'chat', pgn: `[FEN "${x.fen}"]\n1. ${m.san}` }, getLive(), { quality: 'fast' }), p = a.plies[0], n = note(a, 1, x.me);
        return { legale: true, mossa: sayMove(x.fen, m.lan, x.me), giudizio: p.cls, peggiora_di: `${Math.round(p.loss)} punti percentuali`, valutazione_dopo: `${evText(p.ev)} per il Bianco`, spiegazione: n.text.join(' '), risposta_migliore: p.lines[0] ? sayMove(p.fen, p.lines[0].pv[0], x.me) : 'nessuna' };
      },
    },
    {
      name: 'mostra', description: 'Disegna frecce e cerchi sulla scacchiera che lui sta guardando. Usalo quando parli di un attacco, una linea o una mossa.',
      inputSchema: { type: 'object', properties: { frecce: { type: 'array', items: { type: 'string', description: 'due case, es. d8h8' } }, case: { type: 'array', items: { type: 'string' } }, tono: { type: 'string', enum: ['pericolo', 'buono', 'neutro'] } } },
      execute: ({ frecce = [], case: cs = [], tono }: { frecce?: string[]; case?: string[]; tono?: string }) => {
        const kind = tono === 'pericolo' ? ('bad' as const) : tono === 'buono' ? ('good' as const) : ('info' as const);
        const out: Shape[] = [...frecce.filter((f) => sq(f?.slice(0, 2)) && sq(f?.slice(2, 4))).slice(0, 5).map((f) => ({ from: sqIdx(f.slice(0, 2)), to: sqIdx(f.slice(2, 4)), kind })), ...cs.filter(sq).slice(0, 6).map((s) => ({ sq: sqIdx(s), kind }))];
        hands.show(out);
        return { disegnati: out.length };
      },
    },
  ];
}

/** Fuori da Claude: porta la domanda, con la posizione, in una chat vera. */
export function Handoff({ b }: { b: Bubble }) {
  return <a class="btn" target="_blank" rel="noreferrer" href={'https://claude.ai/new?q=' + encodeURIComponent(b.more!)} onClick={() => navigator.clipboard?.writeText(b.more!).then(() => toast('Domanda copiata: se la chat si apre vuota, incollala.'), () => {})}>Chiedi a Claude</a>;
}

type SR = { lang: string; interimResults: boolean; start: () => void; stop: () => void; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void; onend: () => void; onerror: () => void };
const Rec = !inClaude ? ((globalThis as Record<string, unknown>).SpeechRecognition ?? (globalThis as Record<string, unknown>).webkitSpeechRecognition) as (new () => SR) | undefined : undefined;

export function ChatBar({ chat, tips = ['Cosa minaccia?', 'Chi sta vincendo?', 'Cosa giocheresti?'], onSend }: { chat: ReturnType<typeof useChat>; tips?: string[]; onSend?: (q: string) => void }) {
  const [t, setT] = useState(''), [live, setLive] = useState(false), rec = useRef<SR | null>(null), heard = useRef('');
  const send = (q = t) => { if (q.trim()) (setT(''), (onSend ?? chat.ask)(q)); };
  const sendRef = useRef(send);
  sendRef.current = send;
  const d = ear.value;
  useEffect(() => {
    if (!d) return;
    d.onPartial(({ text }) => setT((heard.current + ' ' + text).trim()));
    d.onFinal(({ text }) => setT((heard.current = (heard.current + ' ' + text).trim())));
    d.onState(({ state }) => { setLive(state === 'listening'); if (state === 'idle' && heard.current) (sendRef.current(heard.current), (heard.current = '')); });
  }, [d]);
  const mic = () => {
    chat.stop();
    if (live) return void (d ? d.stop() : rec.current?.stop());
    heard.current = '';
    if (d) return void d.start().catch(() => toast('Il microfono non è disponibile qui.', true));
    const r = (rec.current = new Rec!());
    r.lang = 'it-IT';
    r.interimResults = true;
    r.onresult = (e) => { heard.current = Array.from(e.results).map((x) => x[0].transcript).join(' '); setT(heard.current); };
    r.onend = () => { setLive(false); sendRef.current(heard.current); };
    r.onerror = () => (setLive(false), toast('Non ti sento: controlla il permesso del microfono.', true));
    r.start();
    setLive(true);
  };
  return (
    <div class="chatbar">
      {!t && !chat.busy && tips.length > 0 && <div class="tips">{tips.map((x) => <button key={x} onClick={() => send(x)}>{x}</button>)}</div>}
      <div><input value={t} aria-label="Chiedi all'istruttore" placeholder={live ? 'Ti ascolto…' : 'Chiedimi qualcosa'} onInput={(e) => setT(e.currentTarget.value)} onKeyDown={(e) => e.key === 'Enter' && send()} />
        {(d || Rec) && <button class={'btn' + (live ? ' main' : '')} aria-label={live ? 'Smetti di ascoltare' : 'Parla'} aria-pressed={live} onClick={mic}><Icon n="mic" /></button>}
        <button class="btn main" disabled={chat.busy || !t.trim()} onClick={() => send()}>{chat.busy ? 'Penso…' : 'Invia'}</button></div>
    </div>
  );
}
