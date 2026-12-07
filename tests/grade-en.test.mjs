// Roadmap v3: grade em inglês, no mesmo padrão da ES (item 37): fontes-en.json → grade-en.json/status-en.json,
// páginas /en/ e /en/c/<id>/, seletor de idioma, i18n completo e hreflang.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { escolherIdioma, IDIOMAS } from '../js/i18n.js';
import { gradeDoIdioma, statusDoIdioma, chaveCacheGrade } from '../js/grade-idioma.js';
import { CONFIG_PADRAO } from '../js/config.js';
import { linkCanal, linkPrograma } from '../js/compartilhar-texto.js';
import { linkAbrirNaTv } from '../js/na-tv.js';
import { paginaCanal, paginaHome, alternativasHome } from '../scripts/compartilhar-paginas.mjs';
import { filtrarCanaisKids } from '../js/kids.js';
import { paginaPrograma, linkCanalApp } from '../scripts/programa-paginas.mjs';

const txt = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const ler = (p) => JSON.parse(txt(p));

test('inglês: idioma, grade, status e cache próprios', () => {
  assert.ok(IDIOMAS.includes('en'));
  for (const l of ['en-US', 'en-GB', 'en-CA', 'en']) assert.equal(escolherIdioma('', [l]), 'en', l);
  assert.equal(escolherIdioma('?lang=en', ['pt-BR']), 'en');
  assert.equal(gradeDoIdioma(CONFIG_PADRAO, 'en'), 'data/grade-en.json');
  assert.equal(statusDoIdioma('en'), 'data/status-en.json');
  assert.equal(chaveCacheGrade('en'), 'sintoniza:grade:en');
});

test('links EN: /en/c/<id>/ para compartilhar e ?lang=en na TV', () => {
  assert.equal(linkCanal('https://s.io/', 'lofi-en', 'en'), 'https://s.io/en/c/lofi-en/');
  assert.equal(linkAbrirNaTv('https://s.io', 'lofi-en', 'en'), 'https://s.io/?lang=en&canal=lofi-en&tv=1');
});

test('página de compartilhar e prévia da home em inglês, com hreflang', () => {
  const h = paginaCanal({ canal: { id: 'lofi-en', numero: 400, nome: 'Lo-fi 24h' }, base: 'https://s.io', categoria: 'Music',
    programa: 'Rainy night', hora: '8:00 PM', idioma: 'en' });
  assert.match(h, /<html lang="en">/);
  assert.match(h, /og:locale" content="en_US"/);
  assert.match(h, /url=\/\?lang=en&amp;canal=lofi-en"/);
  assert.match(h, /og:url" content="https:\/\/s\.io\/en\/c\/lofi-en\/"/);
  assert.match(h, /Channel 400 Lo-fi 24h live \| Sintoniza Play/);
  assert.match(h, /on air at 8:00 PM: Rainy night/);
  assert.doesNotMatch(h, /Assistir|ao vivo|en vivo/);
  const home = paginaHome({ base: 'https://s.io', idioma: 'en' });
  assert.match(home, /<html lang="en">/);
  assert.match(home, /url=\/\?lang=en"/);
  assert.match(home, /img\/og\/home-en\.jpg/);
  for (const [l, u] of alternativasHome('https://s.io')) assert.ok(home.includes(`hreflang="${l}" href="${u}"`), l);
  assert.doesNotMatch(home, /<script/);
});

test('página por programa em inglês: /en/p/<videoId>/, lang en e link ?lang=en', () => {
  assert.equal(linkCanalApp('en', 'lofi-en'), '/?lang=en&canal=lofi-en');
  assert.equal(linkPrograma('https://s.io/', 'abcdefghijk', 'en'), 'https://s.io/en/p/abcdefghijk/');
  const h = paginaPrograma({ programa: { videoId: 'abcdefghijk', titulo: 'Rainy night', criador: 'Lofi Girl', canais: ['lofi-en'] },
    canais: { 'lofi-en': { id: 'lofi-en', numero: 400, nome: 'Lo-fi 24h' } }, base: 'https://s.io', idioma: 'en' });
  assert.match(h, /<html lang="en">/);
  assert.match(h, /\/en\/p\/abcdefghijk\//);
  assert.match(h, /Watch on the channel/);
  assert.doesNotMatch(h, /Assistir|Ver en el canal/);
});

test('index.html: seletor com EN, og:locale en_US e hreflang de cada idioma', () => {
  const h = txt('index.html');
  assert.match(h, /<option value="en">EN<\/option>/);
  assert.match(h, /og:locale:alternate" content="en_US"/);
  for (const l of ['pt-BR', 'es', 'en', 'x-default']) assert.match(h, new RegExp(`<link rel="alternate" hreflang="${l}" href="https://`));
});

test('i18n/en.json e i18n/recursos/en.json têm todas as chaves do pt-BR', () => {
  const chaves = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? chaves(v, `${p}${k}.`) : [`${p}${k}`]));
  const val = (o, k) => k.split('.').reduce((x, p) => x?.[p], o);
  for (const arq of ['i18n/en.json', 'i18n/recursos/en.json']) {
    const pt = ler(arq.replace('en.json', 'pt-BR.json')), en = ler(arq);
    const faltam = chaves(pt).filter((k) => val(en, k) == null || val(en, k) === '');
    assert.deepEqual(faltam, [], arq);
  }
});

test('fontes-en.json e grade-en.json: ids -en, ≥ 24 h (ou live), status e kids só infantis', () => {
  const fontes = ler('data/fontes-en.json'), grade = ler('data/grade-en.json'), status = ler('data/status-en.json');
  const pt = ler('data/grade.json');
  assert.ok(fontes.canais.length >= 1);
  assert.equal(new Set(fontes.canais.map((c) => c.numero)).size, fontes.canais.length, 'números únicos');
  for (const c of fontes.canais) {
    assert.match(c.id, /-en$/);
    assert.ok(!pt.canais.some((x) => x.id === c.id), 'id não colide com a grade PT');
    assert.ok(fontes.categorias.some((x) => x.id === c.categoria), c.categoria);
    assert.ok(ler('i18n/en.json').categorias[c.categoria], `categorias.${c.categoria} em en.json`);
    const g = grade.canais.find((x) => x.id === c.id);
    assert.ok(g, `grade tem ${c.id}`);
    const h = g.episodios.reduce((s, e) => s + e.duracao, 0) / 3600;
    assert.ok(h >= 23.5 || g.live?.noAr, `${c.id}: ${h.toFixed(1)} h`);
    assert.ok(status.canais[c.id], `status tem ${c.id}`);
  }
  assert.ok(filtrarCanaisKids(grade.canais).every((c) => c.kids === true && c.numero >= 100 && c.numero <= 199));
  assert.ok(grade.canais.every((c) => c.episodios.every((e) => e.embeddable)));
});

test('fase 2: mix de música, kids 2–6, ciência, documentários de natureza e natureza & relaxar', () => {
  const grade = ler('data/grade-en.json');
  const por = Object.fromEntries(grade.canais.map((c) => [c.numero, c]));
  assert.deepEqual([100, 300, 301, 400, 960].map((n) => por[n]?.categoria), ['kids', 'ciencia', 'ciencia', 'musica', 'natureza']);
  const kids = por[100];
  assert.deepEqual([kids.kids, kids.idades], [true, [2, 6]]);
  assert.ok(kids.episodios.every((e) => e.madeForKids && e.duracao <= 60 * 60), 'kids: madeForKids e ≤ 60 min');
  assert.ok(por[960].episodios.every((e) => e.duracao <= 180 * 60), '960: sem maratonas');
  const docs = por[300].episodios.concat(por[301].episodios);
  assert.ok(!docs.some((e) => /trump|biden|election|politic|gaza|ukrain|hitler|third reich|news/i.test(e.titulo)), 'sem notícias/política/guerra em destaque');
});

test('deploy: publicar.sh, rsync e painel conhecem a grade EN', () => {
  assert.match(txt('deploy/publicar.sh'), /GRADES=\("" "-es" "-en"\)/);
  assert.match(txt('deploy/publicar.sh'), /for idi in es en/);
  const ex = txt('deploy/rsync-excluir.txt').split('\n');
  for (const l of ['/data/grade-en.json', '/data/status-en.json', '/en']) assert.ok(ex.includes(l), l);
  assert.match(txt('deploy/systemd/sintoniza-painel.service'), /grade-en\.json/);
});
