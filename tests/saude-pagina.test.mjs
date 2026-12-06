import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estadoPublico, resumoSaude, LIMIAR_INSTAVEL } from '../js/saude.js';
import fs from 'node:fs';

test('estado público: fora > instável (degradado ou muitos erros em 24 h) > no ar', () => {
  assert.equal(estadoPublico({ estado: 'fora' }, 0), 'fora');
  assert.equal(estadoPublico({ estado: 'degradado' }, 0), 'instavel');
  assert.equal(estadoPublico({ estado: 'ok' }, LIMIAR_INSTAVEL - 1), 'ok');
  assert.equal(estadoPublico({ estado: 'ok' }, LIMIAR_INSTAVEL), 'instavel');
  assert.equal(estadoPublico({ estado: 'ok' }, undefined), 'ok', 'sem dados do coletor não muda nada');
});

test('resumo conta pelos estados públicos', () => {
  const s = { canais: { a: { numero: 1, estado: 'ok' }, b: { numero: 2, estado: 'ok' }, c: { numero: 3, estado: 'degradado' }, d: { numero: 4, estado: 'fora' } } };
  assert.deepEqual(resumoSaude(s), { ok: 2, instavel: 1, fora: 1 });
  assert.deepEqual(resumoSaude(s, { a: 50 }), { ok: 1, instavel: 2, fora: 1 });
});

test('saude: textos em PT e ES com as mesmas chaves', () => {
  const chaves = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? chaves(v, `${p}${k}.`) : [`${p}${k}`])).sort();
  const pt = JSON.parse(fs.readFileSync('i18n/pt-BR.json', 'utf8')).saude;
  const es = JSON.parse(fs.readFileSync('i18n/es.json', 'utf8')).saude;
  assert.ok(pt && es);
  assert.deepEqual(chaves(es), chaves(pt));
  const html = fs.readFileSync('saude.html', 'utf8');
  for (const k of html.matchAll(/data-i18n(?:-aria)?="saude\.([\w.]+)"/g)) assert.ok(chaves(pt).includes(k[1]), k[1]);
});
