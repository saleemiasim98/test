// Chi fa lezione: due persone, se ne sceglie una e parla sempre lei.
import { spoken } from './tutor';

export type Who = 'ginevra' | 'lorenzo';
export type Line = { by: Who; text: string };

export const CAST: Record<Who, {
  name: string; bio: string;
  /** voce naturale di Edge, e tono fra quelli offerti da Claude */
  natural: string; tone: string;
  sample: string;
}> = {
  ginevra: { name: 'Ginevra', bio: 'Voce femminile, chiara e tranquilla.', natural: 'Isabella', tone: 'buttery', sample: 'Ciao, sono Ginevra. Rivediamo le tue partite insieme, una mossa alla volta, con calma.' },
  lorenzo: { name: 'Lorenzo', bio: 'Voce maschile, calda e pacata.', natural: 'Diego', tone: 'rounded', sample: 'Ciao, sono Lorenzo. Rivediamo le tue partite insieme, una mossa alla volta, con calma.' },
};
export const WHO = Object.keys(CAST) as Who[];

const FILE: Record<string, string> = { a: 'a', b: 'bi', c: 'ci', d: 'di', e: 'e', f: 'effe', g: 'gi', h: 'acca' };
const NUM = ['zero', 'uno', 'due', 'tre', 'quattro', 'cinque', 'sei', 'sette', 'otto'];
/** Il testo come va pronunciato: "h 8" diventa "acca otto". */
export const aloud = (s: string) => spoken(s).replace(/_/g, ' ').replace(/(?<![\p{L}\d])([a-h]) ([1-8])(?![\p{L}\d])/gu, (_, f, r) => `${FILE[f]} ${NUM[+r]}`).replace(/[«»]/g, '').replace(/\s+/g, ' ').trim();

/** Per le voci naturali il testo resta intero, a blocchi di frasi: spezzarlo toglie l'intonazione. */
export function breaths(s: string, max = 420): string[] {
  const out: string[] = [];
  for (const x of aloud(s).match(/[^.!?]+[.!?]*/g) ?? []) {
    const t = x.trim();
    if (!t) continue;
    const l = out[out.length - 1];
    if (l && l.length + t.length < max) out[out.length - 1] = l + ' ' + t;
    else out.push(t);
  }
  return out;
}
