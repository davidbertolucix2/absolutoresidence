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

// Avisos (Web Push sem conteúdo): mostra o aviso e, ao tocar, abre a tela de propostas.
self.addEventListener('push', (event) => {
  event.waitUntil(
    self.registration.showNotification('Novidade nas suas propostas', {
      body: 'A construtora atualizou uma proposta sua. Toque para ver.',
      icon: '/img/marca/yes-icone-180.png',
      badge: '/img/marca/yes-icone-180.png',
      tag: 'yes-membros',
      renotify: true,
      data: { url: '/membros/propostas' },
    }),
  );
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/membros/propostas';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => c.url.includes('/membros'));
      if (open) {
        open.navigate(url).catch(() => undefined);
        return open.focus();
      }
      return self.clients.openWindow(url);
    }),
  );
});
