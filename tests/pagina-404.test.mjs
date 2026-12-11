// Página 404 (deploy/caddy/404.caddy): identidade do site, PT/ES/EN no cliente, links para Ao vivo, guia e canais;
// sem JS/CSS inline; funciona em qualquer profundidade de URL (<base href="/">); entra no build.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CANAIS_404, linksDo404, IDIOMAS_404 } from '../js/pagina-404.js';
import { construir } from '../scripts/build.mjs';

const RAIZ = new URL('..', import.meta.url).pathname;
const ler = (f) => readFileSync(join(RAIZ, f), 'utf8');
const html = ler('404.html');

test('404.html: base "/", noindex, CSP sem unsafe-inline, nenhum script/estilo inline', () => {
  assert.match(html, /<base href="\/">/);
  assert.match(html, /<meta name="robots" content="noindex">/);
  const csp = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
  assert.doesNotMatch(csp, /unsafe-inline|unsafe-eval/);
  for (const [s] of html.matchAll(/<script\b[^>]*>/g)) assert.match(s, /\ssrc="/, `script inline: ${s}`);
  assert.doesNotMatch(html, /<style|\sstyle=|\son\w+=/i);
  assert.match(html, /<main id="conteudo"/);
});

test('404.html: links para Ao vivo, guia e canais (PT por padrão, sem JS já funciona)', () => {
  assert.match(html, /<a class="botao botao-forte" href="\/" data-404="vivo"/);
  assert.match(html, /<a class="botao" href="\/#guia" data-404="guia"/);
  for (const c of CANAIS_404['pt-BR']) assert.ok(html.includes(`href="/?canal=${c}"`), c);
});

test('canais sugeridos existem na grade de cada idioma', () => {
  for (const [idioma, arq] of [['pt-BR', 'data/grade.json'], ['es', 'data/grade-es.json'], ['en', 'data/grade-en.json']]) {
    const ids = new Set(JSON.parse(ler(arq)).canais.map((c) => c.id));
    assert.ok(CANAIS_404[idioma].length >= 3);
    for (const c of CANAIS_404[idioma]) assert.ok(ids.has(c), `${idioma}: ${c}`);
  }
});

test('linksDo404: ES/EN levam ?lang e os canais do idioma; PT sem parâmetro', () => {
  assert.deepEqual(IDIOMAS_404, ['pt-BR', 'es', 'en']);
  const pt = linksDo404('pt-BR');
  assert.equal(pt.vivo, '/'); assert.equal(pt.guia, '/#guia');
  const es = linksDo404('es');
  assert.equal(es.vivo, '/?lang=es'); assert.equal(es.guia, '/?lang=es#guia');
  assert.equal(es.canais[0], `/?lang=es&canal=${CANAIS_404.es[0]}`);
  assert.equal(linksDo404('en').canais.length, CANAIS_404.en.length);
  assert.equal(linksDo404('xx').vivo, '/');
});

test('i18n: textos do 404 em pt-BR, es e en', () => {
  for (const f of ['pt-BR', 'es', 'en']) {
    const e = JSON.parse(ler(`i18n/${f}.json`)).erro404;
    for (const k of ['titulo', 'sinal', 'texto', 'vivo', 'guia', 'canais', 'pagina']) assert.ok(e?.[k], `${f}: erro404.${k}`);
  }
  for (const [, k] of html.matchAll(/data-i18n="(erro404\.[\w]+)"/g)) assert.ok(JSON.parse(ler('i18n/pt-BR.json')).erro404[k.split('.')[1]], k);
});

test('build: dist/404.html com CSS e JS com hash e base "/"', async () => {
  const saida = join(await mkdtemp(join(tmpdir(), 'dist-404-')), 'dist');
  const { mapa } = await construir({ saida, id: 't404' });
  const h = await readFile(join(saida, '404.html'), 'utf8');
  assert.match(h, /<base href="\/">/);
  assert.ok(h.includes(`src="${mapa['js/pagina-404.js']}"`), 'módulo com hash');
  assert.match(h, /href="css\/folhas-[0-9a-f]{10}\.css"/);
});
