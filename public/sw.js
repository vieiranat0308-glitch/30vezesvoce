// Service worker: deixa o desafio instalável no celular, mostra uma tela de
// "sem conexão" e recebe as notificações push. A API nunca é guardada.
const VERSAO = 'desafio-v4';
const ESSENCIAIS = ['/offline.html', '/img/app-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSAO).then((c) => c.addAll(ESSENCIAIS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((n) => Promise.all(n.filter((x) => x !== VERSAO).map((x) => caches.delete(x)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (request.mode === 'navigate') {
    e.respondWith(fetch(request).catch(() => caches.match('/offline.html')));
    return;
  }
  e.respondWith(
    fetch(request)
      .then((r) => { if (r.ok) { const c = r.clone(); caches.open(VERSAO).then((cache) => cache.put(request, c)); } return r; })
      .catch(() => caches.match(request).then((r) => r || Response.error())),
  );
});

self.addEventListener('push', (e) => {
  let dados = {};
  try { dados = e.data ? e.data.json() : {}; } catch { dados = { corpo: e.data?.text() }; }
  e.waitUntil(self.registration.showNotification(dados.titulo || 'Desafio Vie', {
    body: dados.corpo || '',
    icon: '/img/app-192.png',
    badge: '/img/badge-96.png',
    tag: dados.tag || undefined,
    data: { url: dados.url || '/' },
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const destino = new URL(e.notification.data?.url || '/', self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((janelas) => {
    const aberta = janelas.find((j) => new URL(j.url).origin === self.location.origin);
    if (aberta) return aberta.focus().then(() => aberta.navigate(destino)).catch(() => self.clients.openWindow(destino));
    return self.clients.openWindow(destino);
  }));
});
