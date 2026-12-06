import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { anunciosPermitidos, canalInfantil, cmpPermitida, CONFIG_PADRAO } from '../js/config.js';
import { montarAnuncios, urlCmp } from '../js/anuncios.js';

const ligado = { ads: { enabled: true, client: 'ca-pub-123', slots: { player: '1', guia: '2' } }, consentimento: { cmp: true } };
const kidsCat = { id: 'kids', categoria: 'kids' };
const kidsFlag = { id: 'x', categoria: 'ciencia', kids: true };
const normal = { id: 'dev', categoria: 'tech', kids: false };

function falsoDoc() {
  const el = (tag) => ({ tag, dataset: {}, attrs: {}, filhos: [], hidden: true,
    setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; },
    replaceChildren(...f) { this.filhos = f; }, get childElementCount() { return this.filhos.length; } });
  const slots = ['player', 'guia'].map((s) => Object.assign(el('aside'), { dataset: { slot: s } }));
  const scripts = [];
  return { slots, scripts, defaultView: {}, createElement: el, querySelectorAll: () => slots, head: { append: (s) => scripts.push(s) } };
}

test('canalInfantil: categoria kids ou flag kids', () => {
  assert.equal(canalInfantil(kidsCat), true);
  assert.equal(canalInfantil(kidsFlag), true);
  assert.equal(canalInfantil(normal), false);
  assert.equal(canalInfantil(null), false);
});

test('anunciosPermitidos: nunca em canal infantil, em nenhum modo', () => {
  assert.equal(anunciosPermitidos(ligado, false, kidsCat), false);
  assert.equal(anunciosPermitidos(ligado, false, kidsFlag), false);
  assert.equal(anunciosPermitidos(ligado, true, normal), false);
  assert.equal(anunciosPermitidos(ligado, false, normal), true);
  assert.equal(anunciosPermitidos(CONFIG_PADRAO, false, normal), false);
});

test('montarAnuncios: canal kids no modo normal não renderiza nem carrega script', () => {
  const doc = falsoDoc();
  const a = montarAnuncios(ligado, false, (k) => k, doc);
  assert.equal(a.aplicar(kidsCat), false);
  assert.ok(doc.slots.every((s) => s.hidden && s.filhos.length === 0));
  assert.equal(doc.scripts.length, 0);
  assert.equal(a.aplicar(normal), true);
  assert.ok(doc.slots.every((s) => !s.hidden && s.filhos.length === 2));
  assert.equal(doc.scripts.length, 2, 'CMP + AdSense');
  assert.ok(doc.scripts[0].src.startsWith('https://fundingchoicesmessages.google.com/'));
  // volta para canal infantil: espaço some
  assert.equal(a.aplicar(kidsFlag), false);
  assert.ok(doc.slots.every((s) => s.hidden && s.filhos.length === 0));
  a.aplicar(normal);
  assert.equal(doc.scripts.length, 2, 'scripts carregados uma vez só');
});

test('montarAnuncios: desligado ou modo kids nunca renderiza', () => {
  for (const [cfg, kids] of [[CONFIG_PADRAO, false], [ligado, true]]) {
    const doc = falsoDoc();
    assert.equal(montarAnuncios(cfg, kids, (k) => k, doc).aplicar(normal), false);
    assert.ok(doc.slots.every((s) => s.hidden && s.filhos.length === 0));
    assert.equal(doc.scripts.length, 0);
  }
});

test('CMP: desligada enquanto ads.enabled=false; URL usa o pub id', () => {
  assert.equal(cmpPermitida(CONFIG_PADRAO), false);
  assert.equal(cmpPermitida({ ...ligado, ads: { ...ligado.ads, enabled: false } }), false);
  assert.equal(cmpPermitida({ ...ligado, consentimento: { cmp: false } }), false);
  assert.equal(cmpPermitida(ligado), true);
  assert.equal(urlCmp('ca-pub-123'), 'https://fundingchoicesmessages.google.com/i/pub-123?ers=1');
  const cfg = JSON.parse(fs.readFileSync(new URL('../config.json', import.meta.url), 'utf8'));
  assert.equal(cfg.ads.enabled, false); assert.equal(cfg.consentimento.cmp, false);
  assert.equal(cfg.contato.email, 'fbaixar@gmail.com'); // contato informado pelo dono (CGRFARINA SERVIÇOS)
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
