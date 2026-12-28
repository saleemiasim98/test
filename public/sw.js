// Funziona anche senza rete: prima la rete per la pagina, prima la copia locale per il resto.
const CACHE = 'secondo-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== CACHE).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const page = e.request.mode === 'navigate', key = page ? new Request(u.origin + u.pathname) : e.request;
  const net = () => fetch(e.request).then((r) => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then((x) => x.put(key, c)); } return r; });
  e.respondWith(page ? net().catch(() => caches.match(key)) : caches.match(key).then((r) => r || net()));
});
