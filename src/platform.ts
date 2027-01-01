// Dentro Claude (pagina pubblicata come artifact) l'istruttore ha un cervello, una voce e un microfono in più.
// Fuori non c'è niente di tutto questo e il programma funziona lo stesso.
import { signal } from '@preact/signals';

export type Tool = { name: string; description: string; inputSchema: object; execute: (x: never) => unknown };
type Msg = { role: 'user' | 'assistant'; content: string };
type Sample = (input: string | Msg[], o?: { onText?: (x: { text: string }) => void; signal?: AbortSignal; tools?: Tool[]; modelTier?: string; cache?: false }) => Promise<{ text: string }>;
type Tts = { speak: (t: { text: string; voice?: string }[] | string, o?: { rate?: number; voice?: string }) => Promise<void>; stop: () => void };
type Dictation = { start: () => Promise<void>; stop: () => Promise<void>; onPartial: (f: (x: { text: string }) => void) => void; onFinal: (f: (x: { text: string }) => void) => void; onState: (f: (x: { state: string }) => void) => void };
const host = (globalThis as { claude?: { use?: (n: string) => Promise<unknown> } }).claude;

/** L'indirizzo del sito. */
export const SITE = 'https://saleemiasim98.github.io/secondo/';
export const inClaude = typeof host?.use === 'function';
export const brain = signal<Sample | null>(null);
export const tts = signal<Tts | null>(null);
export const ear = signal<Dictation | null>(null);
if (inClaude) {
  host!.use!('sample').then((x) => (brain.value = x ? ((...a: Parameters<Sample>) => (x as Sample)(...a)) as Sample : null), () => {});
  host!.use!('tts').then((x) => (tts.value = x as Tts | null), () => {});
  host!.use!('dictation').then((x) => (ear.value = x as Dictation | null), () => {});
}
export type { Msg };
