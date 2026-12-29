// Permite abrir la app sin cobertura (por ejemplo, en el supermercado).
const CACHE = 'recetario-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('recetario-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
const keep = async (req, res) => { if (res.ok) { const c = await caches.open(CACHE); await c.put(req, res.clone()); } return res; };
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.origin === location.origin) e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => keep(e.request, r)).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || Response.error()));
  else if ((u.host === 'www.gstatic.com' && u.pathname.startsWith('/firebasejs/')) || /^fonts\.(googleapis|gstatic)\.com$/.test(u.host)) e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(x => keep(e.request, x))));
});
