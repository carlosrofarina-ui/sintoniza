// Canais/categorias da PARTE 2: toda categoria tem rótulo, cor no design system e só infantis no modo kids.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { filtrarCanaisKids } from '../js/kids.js';

const ler = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const fontes = JSON.parse(ler('data/fontes.json'));
const grade = JSON.parse(ler('data/grade.json'));
const status = JSON.parse(ler('data/status.json'));
const pt = JSON.parse(ler('i18n/pt-BR.json'));
const es = JSON.parse(ler('i18n/es.json'));
const css = ler('css/app.css');

test('canais novos presentes com números e categorias pedidos', () => {
  const por = Object.fromEntries(fontes.canais.map((c) => [c.numero, c]));
  for (const [n, cat] of [[303, 'ciencia'], [304, 'ciencia'], [403, 'musica'], [700, 'games'], [800, 'esportes'], [900, 'viagem'], [950, 'bemestar']]) {
    assert.equal(por[n]?.categoria, cat, `canal ${n}`);
    assert.equal(por[n].kids, false);
  }
  assert.ok(por[102].fontes.some((f) => f.nome === 'LUCCAS TOON'));
  assert.ok(por[302].fontes.some((f) => f.nome === 'Minutos Psíquicos'));
  assert.equal(por[900].fontes.find((f) => f.nome === 'Luisito Comunica').idioma, 'es');
  assert.equal(new Set(fontes.canais.map((c) => c.numero)).size, fontes.canais.length, 'números únicos');
});

test('toda categoria usada tem rótulo pt-BR, chave es e cor clara/escura no CSS', () => {
  const cats = new Set(fontes.canais.map((c) => c.categoria));
  for (const c of cats) {
    assert.ok(fontes.categorias.some((x) => x.id === c), `categoria ${c} declarada`);
    assert.ok(pt.categorias[c], `pt-BR categorias.${c}`);
    assert.ok(c in es.categorias, `es categorias.${c}`);
    assert.ok(css.includes(`[data-cat="${c}"] { --cat: var(--cat-${c}); }`), `regra data-cat ${c}`);
    assert.ok((css.match(new RegExp(`--cat-${c}: #`, 'g')) ?? []).length >= 3, `cor --cat-${c} escura + claras`);
  }
});

test('grade e status cobrem todos os canais com ≥ 24 h (ou live) e modo kids só vê infantis', () => {
  for (const c of fontes.canais) {
    const g = grade.canais.find((x) => x.id === c.id);
    assert.ok(g, `grade tem ${c.id}`);
    const h = g.episodios.reduce((s, e) => s + e.duracao, 0) / 3600;
    assert.ok(h >= 23.5 || g.live?.noAr, `${c.id}: ${h.toFixed(1)} h`);
    assert.ok(status.canais[c.id], `status tem ${c.id}`);
  }
  const kids = filtrarCanaisKids(grade.canais);
  assert.ok(kids.length >= 3 && kids.every((c) => c.kids === true && c.categoria === 'kids'));
  assert.ok(!kids.some((c) => ['games', 'esportes', 'viagem', 'bemestar'].includes(c.categoria)));
});
