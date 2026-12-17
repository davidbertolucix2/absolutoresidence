// Service worker do app (registrado com escopo só desta área: o site da YES nunca é controlado por ele).
// Rede primeiro; sem rede, mostra a última versão da tela que já foi aberta.
const CACHE = 'yes-app-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin || req.url.includes('/api/')) return;
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok && (req.mode === 'navigate' || /\/assets\//.test(req.url))) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req.mode === 'navigate' ? self.registration.scope : req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req.mode === 'navigate' ? self.registration.scope : req).then((hit) => hit || Response.error())),
  );
});
