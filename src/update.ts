// Il sito si aggiorna da solo: ogni tanto, e quando si torna sulla pagina, si guarda se online c'è una versione nuova.
import { signal } from '@preact/signals';
import { inClaude } from './platform';
import { batch, route } from './store';
import { zonos } from './voice/zonos';

/** C'è una versione nuova, ma ricaricare adesso interromperebbe qualcosa. */
export const fresh = signal(false);
const parts = (html: string) => [...new Set(html.match(/assets\/[\w.-]+\.(?:js|css)/g) ?? [])].sort().join();
const site = /^https?:$/.test(location.protocol) && !inClaude;
const mine = site ? parts(document.head.innerHTML) : '';
let last = Date.now();

/** Pagine dove ricaricare non fa perdere niente. */
const calm = () => ['', 'partite', 'info', 'progressi', 'istruttore'].includes(route.value.split('/')[0]) && !batch.value && zonos.value.s !== 'get' && !document.activeElement?.matches('input, textarea');
async function check(back: boolean) {
  if (!mine || fresh.value || Date.now() - last < 60e3) return;
  last = Date.now();
  try {
    const r = await fetch(location.pathname, { cache: 'no-store' }), now = r.ok ? parts(await r.text()) : '';
    if (!now || now === mine) return;
    if (back && calm()) location.reload();
    else fresh.value = true;
  } catch { /* senza rete si riprova dopo */ }
}
export function watch() {
  if (!mine) return;
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void check(true); });
  setInterval(() => { if (document.visibilityState === 'visible') void check(false); }, 5 * 60e3);
  // le copie locali delle versioni vecchie non servono più
  if ('caches' in window) void caches.keys().then(async (ks) => {
    for (const k of ks.filter((x) => x.startsWith('secondo-'))) {
      const c = await caches.open(k);
      for (const q of await c.keys()) { const a = /assets\/[^/?]+$/.exec(q.url)?.[0]; if (a && !mine.includes(a)) await c.delete(q); }
    }
  }).catch(() => {});
}
