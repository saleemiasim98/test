import { computed, effect, signal } from '@preact/signals';
import * as db from './core/db';
import { CAST, type Who } from './core/cast';
import { inClaude } from './platform';
import { download, readShare } from './core/chesscom';
import { analyze, gameFromPgn, moverOf, splitPgns, upgrade, VERSION, type Analysis, type Game, type Quality, type Tag } from './core/game';
import { getPool } from './core/engine';
import { badHabits, type Verdict } from './core/home';
import { compare, drills, mood, profile, habits, type Item } from './core/coach';
import { HABIT, story } from './core/words';
import { localDay, streak } from './core/progress';

const ls = {
  get: (k: string, d: string) => {
    try { return localStorage.getItem('secondo.' + k) ?? d; } catch { return d; }
  },
  set: (k: string, v: string) => {
    try { localStorage.setItem('secondo.' + k, v); } catch { /* memoria non disponibile */ }
  },
};
function saved<T extends string>(k: string, d: T) {
  const s = signal<T>(ls.get(k, d) as T);
  effect(() => ls.set(k, s.value));
  return s;
}
export const nick = saved<string>('nick', '');
export const theme = saved<'auto' | 'dark' | 'light'>('theme', 'auto');
export const sound = saved<'on' | 'off'>('sound', 'on');
export const voice = saved<'on' | 'off'>('voice', 'on');
/** Chi fa lezione: una persona sola, scelta dall'utente. */
export const cast = saved<Who>('istruttore', 'ginevra');
if (!CAST[cast.value]) cast.value = 'ginevra';
export const rate = saved<string>('rate', '1.05');
/** Revisione: quando parla, se ti fa provare prima di dirti l'errore, di chi mostra i momenti chiave, se il motore risponde da solo nelle prove. */
export const talk = saved<'all' | 'key'>('talk', 'all');
export const askFirst = saved<'on' | 'off'>('askFirst', 'off');
export const keysFor = saved<'both' | 'me'>('keysFor', 'both');
export const reply = saved<'on' | 'off'>('reply', 'off');
export const arrows = saved<'on' | 'off'>('arrows', 'on');
export const wood = saved<'salvia' | 'noce' | 'mare' | 'grafite' | 'viola'>('legno', 'salvia');
export const men = saved<'merida' | 'classici'>('men', 'merida');
effect(() => { document.documentElement.dataset.board = wood.value; });
export const goal = saved<string>('goal', '1000');
effect(() => {
  document.documentElement.dataset.theme = theme.value === 'auto' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : theme.value;
});

// ---- indirizzi: #/partita/ID, #/allenamento, ...
// dentro Claude l'indirizzo della pagina non è nostro: lì il percorso resta in memoria
export const route = signal(inClaude ? '' : location.hash.slice(2) || '');
if (inClaude) addEventListener('click', (e) => {
  const a = (e.target as HTMLElement).closest?.('a[href^="#/"]');
  if (a) e.preventDefault(), go(a.getAttribute('href')!.slice(2));
});
else addEventListener('hashchange', () => {
  route.value = location.hash.slice(2);
  scrollTo(0, 0);
});
export const go = (r: string) => {
  if (inClaude) (route.value = r), scrollTo(0, 0);
  else location.hash = '/' + r;
};
/** Le ultime partite in un testo solo, da incollare nella versione dentro Claude. */
export const bundle = (n = 60) => mine.value.slice(0, n).map((g) => g.pgn.trim()).join('\n\n\n');

// ---- dati
export const games = signal<Map<string, Game>>(new Map());
export const analyses = signal<Map<string, Analysis>>(new Map());
export const cards = signal<Map<string, db.Card>>(new Map());
export const eyeRuns = signal<db.EyeRun[]>([]);
export const ready = signal(false);
export const toast = signal<{ text: string; bad?: boolean } | null>(null);
let tt = 0;
export function say(text: string, bad = false) {
  toast.value = { text, bad };
  clearTimeout(tt);
  tt = window.setTimeout(() => (toast.value = null), bad ? 9000 : 4000);
}

export const gameList = computed(() => [...games.value.values()].sort((a, b) => b.end - a.end));
export const mine = computed(() => gameList.value.filter((g) => g.me && g.timeClass !== 'bot' && (!nick.value || !g.owner || g.owner === nick.value.toLowerCase())));
export const items = computed<Item[]>(() => mine.value.flatMap((g) => (analyses.value.has(g.id) ? [{ g, a: analyses.value.get(g.id)! }] : [])));
export const moodNow = computed(() => mood(mine.value));
export const profileNow = computed(() => profile(items.value));
/** Una partita analizzata, in poche parole: serve alla chat. */
const told = (want?: Game['outcome']) => {
  const g = mine.value.find((x) => x.me && analyses.value.has(x.id) && (!want || x.outcome === want));
  if (!g?.me) return null;
  const a = analyses.value.get(g.id)!, s = story(a, g, g.me), foe = g.me === 'w' ? g.black : g.white;
  return { id: g.id, text: `${want === 'loss' ? 'L’ultima che hai perso è' : want === 'win' ? 'L’ultima che hai vinto è' : `L’ultima partita è ${g.outcome === 'win' ? 'una vittoria' : g.outcome === 'loss' ? 'una sconfitta' : 'una patta'}`} contro ${foe}, col ${g.me === 'w' ? 'Bianco' : 'Nero'}. ${s.lines.join(' ')}${s.lesson ? ` L’errore che è costato di più: ${HABIT[s.lesson.tag].name.toLowerCase()}.` : ''}` };
};
export const lastNow = computed(() => ({ any: told(), loss: told('loss'), win: told('win') }));
export const changeNow = computed(() => compare(items.value));
export const habitsNow = computed(() => habits(items.value));
export const drillsNow = computed(() => drills(items.value));
export const dueNow = computed(() => {
  const now = Date.now(), c = cards.value;
  return drillsNow.value.filter((d) => (c.get(d.id)?.due ?? 0) <= now).sort((a, b) => Number(c.has(b.id)) - Number(c.has(a.id)) || b.at - a.at || b.loss - a.loss);
});

export async function boot() {
  const [g, a, c, e] = await Promise.all([db.all('games'), db.all('analyses'), db.all('cards'), db.all('eye')]);
  games.value = new Map(g.map((x) => [x.id, x]));
  analyses.value = new Map(a.filter((x) => x.v === VERSION).map((x) => [x.id, upgrade(x)]));
  cards.value = new Map(c.map((x) => [x.id, x]));
  eyeRuns.value = e;
  ready.value = true;
}
export function addGames(xs: Game[]) {
  const m = new Map(games.value);
  xs.forEach((g) => m.set(g.id, { ...m.get(g.id), ...g }));
  games.value = m;
  db.put('games', xs.map((g) => m.get(g.id)!));
}
export function addAnalysis(a: Analysis, keep = true) {
  analyses.value = new Map(analyses.value).set(a.id, a);
  if (keep) db.put('analyses', [a]);
}
const DAYS = [0, 1, 3, 7, 16, 35];
export function grade(id: string, ok: boolean) {
  const old = cards.value.get(id) ?? { id, box: 0, due: 0, seen: 0, ok: 0 };
  const box = ok ? Math.min(5, old.box + 1) : 0;
  const c = { id, box, due: Date.now() + (ok ? DAYS[box] * 864e5 - 36e5 : 6e5), seen: old.seen + 1, ok: old.ok + (ok ? 1 : 0) };
  cards.value = new Map(cards.value).set(id, c);
  db.put('cards', [c]);
}
export function addEye(r: db.EyeRun) {
  eyeRuns.value = [...eyeRuns.value, r];
  db.put('eye', [r]);
}

// ---- chess.com
export const syncing = signal<string | null>(null);
export const lastSync = signal(+ls.get('sync', '0'));
/** Dentro un'anteprima (per esempio quella di Claude) la rete è spesso bloccata. */
export const inPreview = !inClaude && (() => { try { return window.self !== window.top; } catch { return true; } })();
const explain = (e: unknown) => ((e as Error).message ?? String(e)) + (inPreview ? ' Stai usando un’anteprima: apri saleemiasim98.github.io/secondo nel browser.' : '');
export async function sync(name = nick.value, max = 400): Promise<boolean> {
  if (!name || syncing.value) return false;
  syncing.value = 'Mi collego a chess.com';
  try {
    const known = new Set(mine.value.filter((g) => g.owner === name.toLowerCase()).map((g) => g.id));
    const got = await download(name, max, known, (n) => (syncing.value = `${n} partite scaricate`));
    nick.value = name;
    if (!got.length && !known.size) throw new Error('Il nickname esiste, ma non ci sono partite di scacchi normali da scaricare.');
    const fresh = got.filter((g) => !known.has(g.id)).length;
    addGames(got);
    lastSync.value = Date.now();
    ls.set('sync', String(lastSync.value));
    say(fresh ? `${fresh} partite nuove` : 'Sei già aggiornato');
    return true;
  } catch (e) {
    say(explain(e), true);
    return false;
  } finally {
    syncing.value = null;
  }
}

/** Accetta un PGN, più PGN insieme, o il testo di condivisione di chess.com. */
export async function openText(text: string): Promise<void> {
  const t = text.trim();
  if (!t) return say('Incolla un PGN o il link di una partita.', true);
  const share = /\b1\.\s*\S/.test(t) ? null : readShare(t);
  if (share) {
    if (games.value.has(share.id)) return void go('partita/' + share.id);
    const who = share.names.find((n) => n.toLowerCase() === nick.value.toLowerCase()) ?? (nick.value || share.names[1] || '');
    if (!who) return say('Per aprire un link mi serve il tuo nickname di chess.com. Inseriscilo, poi riprova.', true);
    syncing.value = 'Cerco la partita su chess.com';
    try {
      const got = await download(who, 400, new Set(mine.value.map((g) => g.id)), () => {});
      if (!nick.value && share.names.length) say(`Ho aperto la partita dal lato di ${who}.`);
      addGames(got);
      if (games.value.has(share.id)) go('partita/' + share.id);
      else say('chess.com non ha ancora pubblicato questa partita: di solito servono pochi minuti. Se hai fretta, incolla il PGN.', true);
    } catch (e) {
      say((e as Error).message, true);
    } finally {
      syncing.value = null;
    }
    return;
  }
  try {
    const parts = splitPgns(t);
    const gs = (parts.length ? parts : [t]).map((p) => gameFromPgn(p, nick.value));
    if (gs.length === 1 && gs[0].result === '*') say('Questa partita risulta ancora in corso. Usami solo quando è finita: durante il gioco sarebbe un aiuto esterno, vietato dal regolamento.', true);
    else {
      addGames(gs.filter((g) => g.result !== '*'));
      if (gs.length === 1) go('partita/' + gs[0].id);
      else {
        go('partite');
        say(`${gs.length} partite aggiunte`);
        analyzeMany(gs.filter((g) => g.me).map((g) => g.id).slice(0, 25));
      }
    }
  } catch (e) {
    say((e as Error).message, true);
  }
}

// ---- analisi
export type Job = { id: string; done: number; total: number; wins: (number | null)[] };
export const job = signal<Job | null>(null);
export const batch = signal<{ done: number; total: number } | null>(null);
let ctl: AbortController | null = null;

export async function analyzeOne(id: string, quality: Quality = 'normal', signalIn?: AbortSignal) {
  const g = games.value.get(id);
  if (!g) return;
  const a = await analyze(g, getPool(), {
    quality, signal: signalIn,
    onProgress: (done, total, wins) => (job.value = { id, done, total, wins }),
    onDraft: quality === 'fast' ? undefined : (d) => addAnalysis(d, false),
  });
  addAnalysis(a);
  if (job.value?.id === id) job.value = null;
}
const running = new Set<string>();
export const failed = signal<string | null>(null);
export async function ensure(id: string) {
  if (analyses.value.has(id) || running.has(id) || !games.value.has(id)) return;
  running.add(id);
  failed.value = null;
  try {
    await analyzeOne(id);
  } catch (e) {
    if ((e as Error).name !== 'AbortError') failed.value = (e as Error).message;
  } finally {
    running.delete(id);
    if (job.value?.id === id) job.value = null;
  }
}
/** Durante una lezione a voce le analisi in coda aspettano: il processore serve a parlare. */
export const hold = signal(false);
export async function analyzeMany(ids: string[]) {
  const todo = ids.filter((i) => !analyses.value.has(i));
  if (!todo.length || batch.value) return;
  ctl = new AbortController();
  batch.value = { done: 0, total: todo.length };
  for (const id of todo) {
    while (hold.value && !ctl.signal.aborted) await new Promise((ok) => setTimeout(ok, 400));
    if (ctl.signal.aborted) break;
    try {
      await analyzeOne(id, 'fast', ctl.signal);
    } catch (e) {
      if ((e as Error).name === 'AbortError') break;
    }
    batch.value = { done: batch.value.done + 1, total: todo.length };
  }
  batch.value = null;
  job.value = null;
  const gems = todo.reduce((n, id) => { const a = analyses.value.get(id), me = games.value.get(id)?.me; return n + (a && me ? a.plies.filter((p, i) => p.cls === 'brilliant' && moverOf(a, i) === me).length : 0); }, 0);
  if (gems) say(gems === 1 ? 'Hai fatto una mossa geniale: la trovi in Partite, sotto Geniali.' : `Hai fatto ${gems} mosse geniali: le trovi in Partite, sotto Geniali.`);
}
export const stopBatch = () => ctl?.abort();
export async function eraseAll() {
  stopBatch();
  await db.wipe();
  games.value = new Map();
  analyses.value = new Map();
  cards.value = new Map();
  eyeRuns.value = [];
  book.value = null;
  club.value = { ...EMPTY };
  ls.set('book', 'null');
  nick.value = '';
}

// ---- istruttore a voce
export const homework = signal<{ tag: Tag; at: number } | null>(null);
try { homework.value = JSON.parse(ls.get('homework', 'null')); } catch { /* vecchio formato */ }
export function assign(tag: Tag) {
  homework.value = { tag, at: Date.now() };
  ls.set('homework', JSON.stringify(homework.value));
}
/** Sceglie una frase diversa dall'ultima volta: un istruttore non ripete sempre le stesse parole. */
export function phrase(key: string, xs: string[]): string {
  const k = 'say.' + key, i = (+ls.get(k, String(Math.floor(Math.random() * xs.length))) + 1) % xs.length;
  ls.set(k, String(i));
  return xs[i];
}

// ---- abitudini d'apertura
export const book = signal<{ at: number; n: number; list: Verdict[] } | null>(null);
try { book.value = JSON.parse(ls.get('book', 'null')); } catch { /* vecchio formato */ }
export const booking = signal<string | null>(null);
export async function studyOpenings() {
  if (booking.value) return;
  booking.value = 'Cerco le posizioni in cui torni sempre';
  await new Promise((r) => setTimeout(r, 30));
  try {
    const gs = mine.value.filter((g) => g.timeClass !== 'daily').slice(0, 300);
    const list = await badHabits(gs, getPool(), { onStep: (d, n) => (booking.value = `Posizione ${d} di ${n}`) });
    book.value = { at: Date.now(), n: gs.length, list };
    ls.set('book', JSON.stringify(book.value));
  } catch (e) {
    say('Non riesco a studiare le aperture: ' + (e as Error).message, true);
  }
  booking.value = null;
}
/** Analizza 10 partite di almeno tre settimane fa, per avere un metro di paragone. */
export const oldOnes = computed(() => {
  const now = mine.value[0]?.end ?? 0, old = mine.value.filter((g) => g.end && now - g.end > 21 * 86400);
  return old.slice(0, 40).filter((g) => !analyses.value.has(g.id)).slice(0, 10).map((g) => g.id);
});

// ---- il circolo: tutto quello che fai fuori dalle partite di chess.com
export type Rush = '3' | '5' | 'viva';
export type Club = {
  days: string[]; lessons: Record<string, number>; masters: Record<string, number>; openings: Record<string, number>; drills: Record<string, number>;
  vision: Record<string, number>; bots: Record<string, [number, number, number]>; adapt: number; fav: string[]; spots: { at: number; name: string; fen: string }[];
  pz: { r: number; n: number; ok: number; seen: string[]; line: number[]; th: Record<string, [number, number]>; rush: Partial<Record<Rush, number>>; day: Record<string, boolean>; run: number; best: number };
};
const EMPTY: Club = { days: [], lessons: {}, masters: {}, openings: {}, drills: {}, vision: {}, bots: {}, adapt: 0, fav: [], spots: [], pz: { r: 0, n: 0, ok: 0, seen: [], line: [], th: {}, rush: {}, day: {}, run: 0, best: 0 } };
const readClub = (): Club => { try { const x = JSON.parse(ls.get('club', '{}')); return { ...EMPTY, ...x, pz: { ...EMPTY.pz, ...x.pz } }; } catch { return { ...EMPTY }; } };
export const club = signal<Club>(readClub());
effect(() => ls.set('club', JSON.stringify(club.value)));
/** Aggiorna il circolo e segna che oggi ci sei stato. */
export function mark(f: (c: Club) => Partial<Club>, active = true) {
  const c = club.value, d = localDay();
  club.value = { ...c, ...f(c), days: active && !c.days.includes(d) ? [...c.days.slice(-400), d] : c.days };
}
export const days = computed(() => streak(club.value.days));
/** Il punteggio da cui partire: quello rapid di chess.com, se c'è. */
export const myLevel = computed(() => { const g = mine.value.find((x) => x.timeClass === 'rapid' && x.rated) ?? mine.value.find((x) => x.rated); return (g && (g.me === 'w' ? g.wr : g.br)) || 600; });
export const pzRating = computed(() => club.value.pz.r || Math.max(400, Math.min(1800, myLevel.value + 150)));
export const seen = computed(() => new Set(club.value.pz.seen));
export const star = (id: string) => mark((c) => ({ fav: c.fav.includes(id) ? c.fav.filter((x) => x !== id) : [...c.fav, id] }), false);

// ---- la partita sul tavolo resta anche se chiudi la pagina
export type Seat = { id: string; bot: string | null; elo: number; me: 'w' | 'b'; start: string; clock: [number, number] | null; coach: boolean; moves: string[]; left: [number, number]; over: string | null; at: number };
const readSeat = (): Seat | null => { try { return JSON.parse(ls.get('seat', 'null')); } catch { return null; } };
export const seat = signal<Seat | null>(readSeat());
effect(() => ls.set('seat', JSON.stringify(seat.value)));

// ---- cambiare browser senza perdere niente
type Pack = { secondo: 1; ls: Record<string, string>; games: Game[]; analyses: Analysis[]; cards: db.Card[]; eye: db.EyeRun[] };
export async function pack(): Promise<Blob> {
  const keep: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i)!; if (k.startsWith('secondo.')) keep[k] = localStorage.getItem(k)!; }
  const [games, analyses, cards, eye] = await Promise.all([db.all('games'), db.all('analyses'), db.all('cards'), db.all('eye')]);
  return new Blob([JSON.stringify({ secondo: 1, ls: keep, games, analyses, cards, eye } satisfies Pack)], { type: 'application/json' });
}
/** Aggiunge a quello che c'è già qui; poi la pagina riparte. */
export async function unpackAll(f: Blob): Promise<void> {
  const p = JSON.parse(await f.text()) as Pack;
  if (p.secondo !== 1 || !Array.isArray(p.games)) throw new Error('non è un file di Secondo');
  await db.put('games', p.games);
  await db.put('analyses', p.analyses);
  await db.put('cards', p.cards);
  await db.put('eye', p.eye);
  for (const [k, v] of Object.entries(p.ls)) if (k.startsWith('secondo.') && typeof v === 'string') localStorage.setItem(k, v);
}
