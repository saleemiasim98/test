// Dati pubblici di chess.com (partite già finite). Nessuna password, nessuna chiave.
import type { Color } from './board';
import type { Game, Outcome } from './game';

type Side = { username: string; rating: number; result: string };
export type Raw = { url: string; pgn?: string; time_control: string; end_time: number; rated: boolean; time_class: string; rules: string; white: Side; black: Side };

const API = 'https://api.chess.com/pub/player/';
const HOW: Record<string, string> = {
  checkmated: 'scacco matto', resigned: 'abbandono', timeout: 'tempo scaduto', abandoned: 'partita lasciata', agreed: "patta d'accordo", repetition: 'ripetizione',
  stalemate: 'stallo', insufficient: 'materiale insufficiente', '50move': '50 mosse', timevsinsufficient: 'tempo e materiale insufficiente',
};

export function fromRaw(r: Raw, nick: string): Game | null {
  if (r.rules !== 'chess' || !r.pgn) return null;
  const n = nick.toLowerCase();
  const me: Color | null = r.white.username.toLowerCase() === n ? 'w' : r.black.username.toLowerCase() === n ? 'b' : null;
  const result = r.white.result === 'win' ? '1-0' : r.black.result === 'win' ? '0-1' : '1/2-1/2';
  const outcome: Outcome | null = !me ? null : result === '1/2-1/2' ? 'draw' : (result === '1-0') === (me === 'w') ? 'win' : 'loss';
  const loser = r.white.result === 'win' ? r.black.result : r.white.result;
  return {
    id: 'c' + (r.url.match(/(\d+)\/?$/)?.[1] ?? r.end_time), url: r.url, pgn: r.pgn, end: r.end_time, timeClass: r.time_class, tc: r.time_control, rated: r.rated,
    white: r.white.username, black: r.black.username, wr: r.white.rating, br: r.black.rating, result, how: HOW[loser] ?? loser, me, outcome, owner: n,
  };
}

async function get(url: string, cache: RequestCache = 'default') {
  let r: Response;
  try {
    r = await fetch(url, { cache, signal: AbortSignal.timeout(25000) });
  } catch {
    throw new Error('Non riesco a raggiungere chess.com. Controlla la connessione e riprova.');
  }
  if (r.status === 404) throw new Error('Questo nickname non esiste su chess.com. Controlla come è scritto.');
  if (r.status === 429) throw new Error('chess.com chiede di rallentare. Riprova tra un minuto.');
  if (!r.ok) throw new Error(`chess.com ha risposto con un errore (${r.status}). Riprova tra poco.`);
  return r.json();
}

/** Scarica le partite dalla più recente; si ferma a `max` o quando incontra un mese già noto. */
export async function download(nick: string, max: number, known: Set<string>, onStep: (n: number) => void): Promise<Game[]> {
  const { archives } = (await get(`${API}${encodeURIComponent(nick.toLowerCase())}/games/archives`, 'no-cache')) as { archives: string[] };
  const out: Game[] = [];
  for (const [i, url] of [...archives].reverse().entries()) {
    const { games } = (await get(url, i === 0 ? 'no-cache' : 'default')) as { games: Raw[] };
    const page = games.map((g) => fromRaw(g, nick)).filter((g): g is Game => !!g).reverse();
    out.push(...page);
    onStep(out.length);
    if (out.length >= max || (page.length > 0 && page.every((g) => known.has(g.id)))) break;
  }
  return out;
}

/** Testo di condivisione: "Anna vs Bruno - https://www.chess.com/live/game/123456789" */
export function readShare(text: string): { id: string; names: string[] } | null {
  const m = text.match(/chess\.com\/(?:[a-z]{2}\/)?(?:analysis\/)?(?:live\/|daily\/)?(?:game\/)?(?:live\/|daily\/)?(\d{6,})/);
  if (!m) return null;
  const v = text.match(/([\w-]{3,25})\s+vs\.?\s+([\w-]{3,25})/i);
  return { id: 'c' + m[1], names: v ? [v[1], v[2]] : [] };
}
