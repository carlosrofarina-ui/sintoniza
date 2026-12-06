import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { anunciosPermitidos, canalInfantil, cmpPermitida } from '../js/config.js';
import { montarAnuncios, urlCmp, normalizar, carregarConfigAnuncios, DESLIGADO } from '../js/anuncios.js';

const CLIENT = 'ca-pub-1234567890123456';
const ligado = normalizar({ ligado: true, redes: { adsense: { ligada: true, client: CLIENT, slots: { player: '1234567890', guia: '2234567890' }, cmp: true } },
  espacos: { player: 'adsense', guia: 'adsense' } });
const kidsCat = { id: 'kids', categoria: 'kids' };
const kidsFlag = { id: 'x', categoria: 'ciencia', kids: true };
const normal = { id: 'dev', categoria: 'tech', kids: false };

function falsoDoc() {
  const el = (tag) => ({ tag, dataset: {}, attrs: {}, filhos: [], hidden: true, ouvintes: {},
    setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; },
    replaceChildren(...f) { this.filhos = f; }, append(...f) { this.filhos.push(...f); }, get childElementCount() { return this.filhos.length; },
    addEventListener(t, f) { this.ouvintes[t] = f; }, querySelectorAll() { return this.botoes ?? []; } });
  const slots = ['player', 'guia'].map((s) => Object.assign(el('aside'), { dataset: { slot: s } }));
  const banner = el('aside');
  banner.botoes = ['sim', 'nao'].map((e) => Object.assign(el('button'), { dataset: { escolha: e } }));
  const scripts = [];
  return { slots, scripts, banner, defaultView: {}, createElement: el, querySelectorAll: () => slots,
    getElementById: (id) => (id === 'consentimento-anuncios' ? banner : null), head: { append: (s) => scripts.push(s) } };
}
const memoria = (v = {}) => ({ getItem: (k) => v[k] ?? null, setItem: (k, x) => { v[k] = x; }, v });

test('canalInfantil: categoria kids ou flag kids', () => {
  assert.equal(canalInfantil(kidsCat), true);
  assert.equal(canalInfantil(kidsFlag), true);
  assert.equal(canalInfantil(normal), false);
  assert.equal(canalInfantil(null), false);
});

test('anunciosPermitidos: nunca em canal infantil, em nenhum modo; padrão desligado', () => {
  assert.equal(anunciosPermitidos(ligado, false, kidsCat), false);
  assert.equal(anunciosPermitidos(ligado, false, kidsFlag), false);
  assert.equal(anunciosPermitidos(ligado, true, normal), false);
  assert.equal(anunciosPermitidos(ligado, false, normal), true);
  assert.equal(anunciosPermitidos(DESLIGADO, false, normal), false);
  assert.equal(anunciosPermitidos({ ...ligado, ligado: false }, false, normal), false, 'chave mestra');
});

test('normalizar: só campos conhecidos e IDs no formato; lixo vira desligado', () => {
  assert.deepEqual(normalizar(null), DESLIGADO);
  assert.deepEqual(normalizar('x'), DESLIGADO);
  const n = normalizar({ ligado: true, redes: { adsense: { ligada: true, client: 'pub-errado', slots: { player: '1' } },
    outra: { ligada: true, src: 'http://inseguro.example/a.js' }, amazon: { ligada: true, tag: 'a b' } }, espacos: { player: 'adsense', guia: 'outra', extra: 'x' } });
  assert.equal(n.redes.adsense.ligada, false);
  assert.equal(n.redes.outra.ligada, false);
  assert.equal(n.redes.amazon.ligada, false);
  assert.deepEqual(Object.keys(n.espacos), ['player', 'guia']);
});

test('carregarConfigAnuncios: falha de rede, HTTP ruim ou timeout → tudo desligado', async () => {
  assert.deepEqual(await carregarConfigAnuncios('api/anuncios', { fetch: async () => { throw new Error('x'); } }), DESLIGADO);
  assert.deepEqual(await carregarConfigAnuncios('api/anuncios', { fetch: async () => ({ ok: false }) }), DESLIGADO);
  assert.deepEqual(await carregarConfigAnuncios('', { fetch: async () => { throw new Error('não deveria buscar'); } }), DESLIGADO);
  const lento = (_, { signal }) => new Promise((_, rej) => signal.addEventListener('abort', () => rej(new Error('abort'))));
  assert.deepEqual(await carregarConfigAnuncios('api/anuncios', { fetch: lento, timeoutMs: 10 }), DESLIGADO);
  const ok = await carregarConfigAnuncios('api/anuncios', { fetch: async () => ({ ok: true, json: async () => ({ ligado: true, redes: { amazon: { ligada: true, tag: 'sintoniza-20' } }, espacos: { guia: 'amazon' } }) }) });
  assert.equal(ok.espacos.guia, 'amazon');
});

test('montarAnuncios: canal kids no modo normal não renderiza nem carrega script', () => {
  const doc = falsoDoc();
  const a = montarAnuncios(ligado, false, (k) => k, doc, { storage: memoria() });
  assert.equal(a.aplicar(kidsCat), false);
  assert.ok(doc.slots.every((s) => s.hidden && s.filhos.length === 0));
  assert.equal(doc.scripts.length, 0);
  assert.equal(a.aplicar(normal), true);
  assert.ok(doc.slots.every((s) => !s.hidden && s.filhos.length === 2));
  assert.equal(doc.scripts.length, 2, 'CMP + AdSense');
  assert.ok(doc.scripts[0].src.startsWith('https://fundingchoicesmessages.google.com/'));
  assert.equal(a.aplicar(kidsFlag), false);
  assert.ok(doc.slots.every((s) => s.hidden && s.filhos.length === 0));
  a.aplicar(normal);
  assert.equal(doc.scripts.length, 2, 'scripts carregados uma vez só');
});

test('montarAnuncios: desligado ou modo kids nunca renderiza', () => {
  for (const [cfg, kids] of [[DESLIGADO, false], [ligado, true]]) {
    const doc = falsoDoc();
    assert.equal(montarAnuncios(cfg, kids, (k) => k, doc, { storage: memoria() }).aplicar(normal), false);
    assert.ok(doc.slots.every((s) => s.hidden && s.filhos.length === 0));
    assert.equal(doc.scripts.length, 0);
  }
});

test('consentimento: sem CMP e sem escolha → aviso visível e anúncios não personalizados', () => {
  const cfg = normalizar({ ...ligado, redes: { ...ligado.redes, adsense: { ...ligado.redes.adsense, cmp: false } } });
  const doc = falsoDoc(); const st = memoria();
  montarAnuncios(cfg, false, (k) => k, doc, { storage: st }).aplicar(normal);
  assert.equal(doc.banner.hidden, false);
  assert.equal(doc.defaultView.adsbygoogle.requestNonPersonalizedAds, 1);
  doc.banner.botoes[0].ouvintes.click();
  assert.equal(st.v['sintoniza:consentimento-anuncios'], 'sim');
  assert.equal(doc.banner.hidden, true);
  assert.equal(doc.defaultView.adsbygoogle.requestNonPersonalizedAds, 0);
  const doc2 = falsoDoc();
  montarAnuncios(cfg, false, (k) => k, doc2, { storage: memoria({ 'sintoniza:consentimento-anuncios': 'nao' }) }).aplicar(normal);
  assert.equal(doc2.banner.hidden, true);
  assert.equal(doc2.defaultView.adsbygoogle.requestNonPersonalizedAds, 1);
});

test('Amazon: link de afiliado sem script; app não carrega redes web; AdMob só com plugin e fora do kids', () => {
  const cfg = normalizar({ ligado: true, redes: { amazon: { ligada: true, tag: 'sintoniza-20' }, adsense: ligado.redes.adsense,
    admob: { ligada: true, app_id: 'ca-app-pub-1234567890123456~1234567890', banner: 'ca-app-pub-1234567890123456/1234567890' } },
    espacos: { player: 'adsense', guia: 'amazon' } });
  const doc = falsoDoc();
  montarAnuncios(cfg, false, (k) => k, doc, { storage: memoria() }).aplicar(normal);
  const a = doc.slots[1].filhos[1];
  assert.match(a.href, /^https:\/\/www\.amazon\.com\.br\/\?tag=sintoniza-20/);
  assert.equal(a.rel, 'sponsored noopener');
  const chamadas = [];
  const admob = { mostrar: (b) => chamadas.push(['mostrar', b]), esconder: () => chamadas.push(['esconder']) };
  const app = falsoDoc();
  const m = montarAnuncios(cfg, false, (k) => k, app, { storage: memoria(), nativo: true, admob });
  m.aplicar(normal);
  assert.equal(app.scripts.length, 0, 'app: nenhum script de rede web');
  assert.equal(app.slots[0].hidden, true, 'AdSense não aparece no app');
  assert.equal(app.slots[1].hidden, false, 'link Amazon pode');
  m.aplicar(kidsCat);
  assert.deepEqual(chamadas, [['mostrar', 'ca-app-pub-1234567890123456/1234567890'], ['esconder']]);
});

test('CMP: só com AdSense ligado e cmp=true; URL usa o pub id', () => {
  assert.equal(cmpPermitida(DESLIGADO), false);
  assert.equal(cmpPermitida({ ...ligado, ligado: false }), false);
  assert.equal(cmpPermitida(ligado), true);
  assert.equal(urlCmp('ca-pub-123'), 'https://fundingchoicesmessages.google.com/i/pub-123?ers=1');
  const cfg = JSON.parse(fs.readFileSync(new URL('../config.json', import.meta.url), 'utf8'));
  assert.equal(cfg.ads, undefined, 'anúncios saíram do config.json: vêm do painel (/api/anuncios)');
  assert.equal(cfg.contato.email, 'fbaixar@gmail.com'); // contato informado pelo dono (CGRFARINA SERVIÇOS)
});

test('CSP do <meta>: inclui as origens das redes aprovadas e nunca unsafe-inline', () => {
  const h = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const csp = h.match(/Content-Security-Policy" content="([^"]+)"/)[1];
  assert.doesNotMatch(csp, /unsafe-inline|unsafe-eval/);
  for (const o of ['https://pagead2.googlesyndication.com', 'https://fundingchoicesmessages.google.com', 'https://z-na.amazon-adsystem.com']) assert.ok(csp.includes(o), o);
  assert.match(csp, /connect-src 'self'/);
});

const ler = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('saude.html não tem anúncio', () => {
  const h = ler('saude.html');
  assert.doesNotMatch(h, /class="anuncio|adsbygoogle|anuncios\.js|googlesyndication/);
  assert.doesNotMatch(ler('js/saude.js'), /anuncio/);
});

test('anúncio do player fica fora do bloco do player', () => {
  const h = ler('index.html');
  const ini = h.indexOf('<section id="player-area"'); const fim = h.indexOf('</section>', ini);
  assert.ok(ini > 0 && fim > ini);
  assert.doesNotMatch(h.slice(ini, fim), /class="anuncio/);
  assert.match(ler('css/app.css'), /\.anuncio-player \{[^}]*margin-block-start: 2rem/);
});

test('páginas legais: rascunho, links obrigatórios e contato placeholder', () => {
  for (const f of ['privacidade.html', 'termos.html', 'criadores.html']) {
    const h = ler(f);
    assert.match(h, /data-i18n="legal.rascunho"/, f);
    assert.match(h, /href="privacidade.html"/, f); assert.match(h, /href="termos.html"/, f);
    assert.doesNotMatch(h, /unsafe-inline|<script>(?!<\/script>)|style="/, f);
    assert.doesNotMatch(h, /mailto:|@[a-z0-9-]+\.(com|br|org)/i, f); // nenhum e-mail real inventado
  }
  assert.match(ler('termos.html'), /https:\/\/www.youtube.com\/t\/terms/);
  assert.match(ler('termos.html'), /https:\/\/policies.google.com\/privacy/);
  assert.match(ler('privacidade.html'), /localStorage/);
});

test('grade: todo canal infantil (incl. 102) bloqueia anúncio no modo normal', () => {
  const g = JSON.parse(ler('data/grade.json'));
  const c102 = g.canais.find((c) => c.numero === 102);
  assert.ok(c102 && canalInfantil(c102), 'canal 102 é infantil');
  for (const c of g.canais.filter(canalInfantil)) assert.equal(anunciosPermitidos(ligado, false, c), false, c.id);
});
