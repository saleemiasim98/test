// Geometria della scacchiera: attacchi, scambi, linee aperte, inchiodature.
// Caselle numerate da 0 (a8) a 63 (h1). Un pezzo è una lettera FEN: maiuscola = Bianco.

export type Color = 'w' | 'b';
export type Board = string[];

export const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
export const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');
export const colorOf = (p: string): Color => (p === p.toUpperCase() ? 'w' : 'b');
export const val = (p: string) => (p ? VALUE[p.toLowerCase()] : 0);
export const sqName = (i: number) => 'abcdefgh'[i & 7] + (8 - (i >> 3));
export const sqIdx = (s: string) => (8 - Number(s[1])) * 8 + s.charCodeAt(0) - 97;

export function parseBoard(fen: string): Board {
  const b: Board = [];
  for (const ch of fen.split(' ')[0]) {
    if (ch === '/') continue;
    if (ch >= '1' && ch <= '8') for (let k = 0; k < +ch; k++) b.push('');
    else b.push(ch);
  }
  return b;
}
export const turnOf = (fen: string) => fen.split(' ')[1] as Color;

const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const ORTH = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const KNIGHT = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const ALL = [...DIAG, ...ORTH];
const inside = (r: number, c: number) => r >= 0 && r < 8 && c >= 0 && c < 8;

export const isSlider = (p: string) => 'brq'.includes(p.toLowerCase()) && p !== '';
export function sliderDirs(p: string) {
  const t = p.toLowerCase();
  return t === 'b' ? DIAG : t === 'r' ? ORTH : t === 'q' ? ALL : [];
}

/** Case attaccate dal pezzo in `from` (comprese quelle occupate dai propri pezzi, cioè difese). */
export function attacksFrom(b: Board, from: number): number[] {
  const p = b[from];
  if (!p) return [];
  const r = from >> 3, c = from & 7, t = p.toLowerCase(), out: number[] = [];
  if (t === 'p') {
    const dr = colorOf(p) === 'w' ? -1 : 1;
    for (const dc of [-1, 1]) if (inside(r + dr, c + dc)) out.push((r + dr) * 8 + c + dc);
  } else if (t === 'n' || t === 'k') {
    for (const [dr, dc] of t === 'n' ? KNIGHT : ALL) if (inside(r + dr, c + dc)) out.push((r + dr) * 8 + c + dc);
  } else {
    for (const [dr, dc] of sliderDirs(p))
      for (let y = r + dr, x = c + dc; inside(y, x); y += dr, x += dc) {
        out.push(y * 8 + x);
        if (b[y * 8 + x]) break;
      }
  }
  return out;
}

export function attackers(b: Board, sq: number, by: Color): number[] {
  const out: number[] = [];
  for (let i = 0; i < 64; i++) if (b[i] && colorOf(b[i]) === by && attacksFrom(b, i).includes(sq)) out.push(i);
  return out;
}

export const kingSq = (b: Board, c: Color) => b.indexOf(c === 'w' ? 'K' : 'k');
export function inCheck(b: Board, c: Color) {
  const k = kingSq(b, c);
  return k >= 0 && attackers(b, k, other(c)).length > 0;
}

export function apply(b: Board, from: number, to: number, promo?: string): Board {
  const n = b.slice();
  const p = n[from];
  if (p.toLowerCase() === 'p' && (from & 7) !== (to & 7) && !n[to]) n[(from >> 3) * 8 + (to & 7)] = ''; // en passant
  if (p.toLowerCase() === 'k' && Math.abs((from & 7) - (to & 7)) === 2) {
    const row = from & ~7, short = (to & 7) === 6;
    n[row + (short ? 5 : 3)] = n[row + (short ? 7 : 0)];
    n[row + (short ? 7 : 0)] = '';
  }
  const last = to >> 3 === 0 || to >> 3 === 7;
  const q = promo ?? (p.toLowerCase() === 'p' && last ? 'q' : undefined);
  n[to] = q ? (colorOf(p) === 'w' ? q.toUpperCase() : q.toLowerCase()) : p;
  n[from] = '';
  return n;
}
export const applyUci = (b: Board, uci: string) => apply(b, sqIdx(uci.slice(0, 2)), sqIdx(uci.slice(2, 4)), uci[4]);

/** La cattura è legale? (non lascia il proprio re sotto scacco) */
export function legalCapture(b: Board, from: number, to: number) {
  return !inCheck(apply(b, from, to), colorOf(b[from]));
}

/** Guadagno di materiale di chi cattura per primo in `to` partendo da `from`, con tutte le riprese. */
export function exchange(b: Board, from: number, to: number): number {
  const gain = val(b[to]);
  const next = apply(b, from, to);
  return gain - bestRecapture(next, to, other(colorOf(b[from])));
}
function bestRecapture(b: Board, to: number, by: Color): number {
  const cands = attackers(b, to, by).sort((x, y) => val(b[x]) - val(b[y]));
  for (const a of cands) {
    if (!legalCapture(b, a, to)) continue;
    const g = val(b[to]) - bestRecapture(apply(b, a, to), to, other(by));
    return Math.max(0, g);
  }
  return 0;
}

export type Hanging = { sq: number; piece: string; by: number; gain: number };

/** La cattura più conveniente del pezzo in `sq`, se fa guadagnare materiale. */
export function bestCaptureOf(b: Board, sq: number): Hanging | null {
  const p = b[sq];
  if (!p || p.toLowerCase() === 'k') return null;
  let best: Hanging | null = null;
  for (const a of attackers(b, sq, other(colorOf(p)))) {
    if (!legalCapture(b, a, sq)) continue;
    const g = exchange(b, a, sq);
    if (g > 0 && (!best || g > best.gain || (g === best.gain && val(b[a]) < val(b[best.by])))) best = { sq, piece: p, by: a, gain: g };
  }
  return best;
}

/** Tutti i pezzi di `victim` che l'avversario potrebbe prendere guadagnandoci. */
export function hanging(b: Board, victim: Color, min = 1): Hanging[] {
  const out: Hanging[] = [];
  for (let i = 0; i < 64; i++)
    if (b[i] && colorOf(b[i]) === victim) {
      const h = bestCaptureOf(b, i);
      if (h && h.gain >= min) out.push(h);
    }
  return out.sort((x, y) => y.gain - x.gain);
}

export function between(a: number, z: number): number[] {
  const r1 = a >> 3, c1 = a & 7, r2 = z >> 3, c2 = z & 7;
  const dr = Math.sign(r2 - r1), dc = Math.sign(c2 - c1);
  if (!(r1 === r2 || c1 === c2 || Math.abs(r1 - r2) === Math.abs(c1 - c2))) return [];
  const out: number[] = [];
  for (let r = r1 + dr, c = c1 + dc; r !== r2 || c !== c2; r += dr, c += dc) out.push(r * 8 + c);
  return out;
}
export type LineKind = 'diagonale' | 'colonna' | 'traversa';
export function lineKind(a: number, z: number): LineKind | null {
  if ((a & 7) === (z & 7)) return 'colonna';
  if (a >> 3 === z >> 3) return 'traversa';
  return Math.abs((a >> 3) - (z >> 3)) === Math.abs((a & 7) - (z & 7)) ? 'diagonale' : null;
}
export const distance = (a: number, z: number) => Math.max(Math.abs((a >> 3) - (z >> 3)), Math.abs((a & 7) - (z & 7)));

export type OpenedLine = { slider: number; target: number; through: number; kind: LineKind };

/** Linee che prima erano chiuse e che la mossa ha aperto verso un pezzo avversario. */
export function openedLines(before: Board, after: Board, from: number): OpenedLine[] {
  const out: OpenedLine[] = [];
  if (after[from]) return out;
  for (let s = 0; s < 64; s++) {
    if (!isSlider(after[s]) || before[s] !== after[s]) continue;
    for (const t of attacksFrom(after, s)) {
      if (!after[t] || colorOf(after[t]) === colorOf(after[s])) continue;
      if (between(s, t).includes(from) && !attacksFrom(before, s).includes(t)) out.push({ slider: s, target: t, through: from, kind: lineKind(s, t)! });
    }
  }
  return out.sort((a, z) => val(after[z.target]) - val(after[a.target]));
}

/** Pezzi avversari che il pezzo in `sq` attacca "sul serio": il re, o pezzi che conviene prendere. */
export function realTargets(b: Board, sq: number): number[] {
  const me = colorOf(b[sq]);
  return attacksFrom(b, sq).filter((t) => {
    if (!b[t] || colorOf(b[t]) === me) return false;
    const k = b[t].toLowerCase();
    if (k === 'k') return true;
    if (k === 'p') return false;
    return exchange(b, sq, t) > 0 && legalCapture(b, sq, t);
  });
}

export type Pin = { pinner: number; pinned: number; behind: number };
/** Inchiodature create dal pezzo in `sq` contro un pezzo che ha dietro qualcosa di più prezioso. */
export function pinsBy(b: Board, sq: number): Pin[] {
  if (!isSlider(b[sq])) return [];
  const me = colorOf(b[sq]), out: Pin[] = [];
  for (const t of attacksFrom(b, sq)) {
    if (!b[t] || colorOf(b[t]) === me || b[t].toLowerCase() === 'k') continue;
    const x = b.slice();
    x[t] = '';
    const behind = attacksFrom(x, sq).find((u) => between(sq, u).includes(t) && x[u]);
    if (behind !== undefined && colorOf(b[behind]) !== me && val(b[behind]) > val(b[t]) && val(b[behind]) > val(b[sq])) out.push({ pinner: sq, pinned: t, behind });
  }
  return out;
}

export function material(b: Board, c: Color) {
  let s = 0;
  for (const p of b) if (p && p.toLowerCase() !== 'k') s += colorOf(p) === c ? val(p) : -val(p);
  return s;
}
export function heavyMaterial(b: Board) {
  let s = 0;
  for (const p of b) if (p && !'pk'.includes(p.toLowerCase())) s += val(p);
  return s;
}
/** Quante volte ogni casa è controllata, Bianco meno Nero. */
export function control(b: Board): number[] {
  const out = new Array(64).fill(0);
  for (let i = 0; i < 64; i++) if (b[i]) for (const t of attacksFrom(b, i)) out[t] += colorOf(b[i]) === 'w' ? 1 : -1;
  return out;
}
