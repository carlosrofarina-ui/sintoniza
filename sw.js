// Service worker do Sintoniza Play.
// VERSAO e CASCA são carimbadas por scripts/carimbar_sw.py em cada publicação (deploy/publicar.sh),
// a partir do commit + hash do conteúdo da casca: código novo => sw.js novo => caches antigos apagados.
// Não edite à mão; no repositório ficam os valores de desenvolvimento.
const VERSAO = 'sintoniza-dev'; // @carimbo:versao
const CASCA = ['./', 'index.html']; // @carimbo:casca

// Estratégia por caminho (pura, testada em tests/sw.test.mjs):
//   'rede'  — rede primeiro, cache só offline: navegação/HTML, grade, i18n, config
//   'swr'   — cache na hora e revalida em segundo plano: JS/CSS (a versão carimbada troca o cache inteiro)
//   'cache' — cache primeiro: fontes, imagens, manifesto
function estrategia(pathname, modo) {
  if (modo === 'navigate' || /\/$|\.html$/.test(pathname)) return 'rede';
  if (/\/(data|i18n)\/|\/config\.json$/.test(pathname)) return 'rede';
  if (/\.(m?js|css)$/.test(pathname)) return 'swr';
  return 'cache';
}

const guardar = (req, res) => {
  if (res && res.ok && res.type === 'basic') { const c = res.clone(); caches.open(VERSAO).then((k) => k.put(req, c)); }
  return res;
};
const daRede = (req) => fetch(req).then((r) => guardar(req, r));

function responder(req, modo) {
  if (modo === 'rede') {
    return daRede(req).catch(() => caches.match(req).then((r) => r ?? (req.mode === 'navigate' ? caches.match('index.html') : Response.error())));
  }
  return caches.match(req).then((emCache) => {
    if (modo === 'cache' && emCache) return emCache;
    const viaRede = daRede(req);
    if (emCache) { viaRede.catch(() => {}); return emCache; }
    return viaRede;
  });
}

self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSAO)
  .then((c) => c.addAll(CASCA.map((u) => new Request(u, { cache: 'reload' }))))
  .then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys()
  .then((ks) => Promise.all(ks.filter((k) => k !== VERSAO).map((k) => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener('message', (e) => { if (e.data === 'versao') e.source?.postMessage({ versao: VERSAO }); });
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(responder(e.request, estrategia(url.pathname, e.request.mode)));
});
