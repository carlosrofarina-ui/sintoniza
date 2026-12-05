// Service worker: casca do app em cache; grade e i18n sempre tentam a rede primeiro.
const VERSAO = 'sintoniza-play-v3'; // recurso:zapping (novos arquivos na casca);
const CASCA = ['./', 'index.html', 'css/app.css', 'js/app.js', 'js/agenda.js', 'js/cache.js', 'js/config.js', 'js/i18n.js',
  'js/favoritos.js', 'js/kids.js', 'js/player.js', 'js/epg.js', 'js/anuncios.js', 'js/tema-inicial.js', 'img/icone.svg', 'img/icone-mono.svg', 'manifest.webmanifest',
  'js/grade-tempo.js', 'js/movimento.js', 'fonts/chakra-petch-latin-600-normal.woff2', 'fonts/chakra-petch-latin-700-normal.woff2', 'fonts/manrope-latin-wght-normal.woff2',
  'js/recursos/zapping.js', 'js/recursos/audiencia.js', 'css/recursos/zapping.css']; // recurso:zapping

self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSAO).then((c) => c.addAll(CASCA)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSAO).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const dinamico = /\/(data|i18n)\/|config\.json$/.test(url.pathname);
  e.respondWith(dinamico
    ? fetch(e.request).catch(() => caches.match(e.request))
    : caches.match(e.request).then((r) => r ?? fetch(e.request)));
});
