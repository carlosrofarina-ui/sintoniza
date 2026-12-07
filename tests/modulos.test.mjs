import { test } from 'node:test';
import assert from 'node:assert/strict';
import { escolherIdioma, traduzir, IDIOMAS } from '../js/i18n.js';
import { carregarGrade } from '../js/cache.js';
import { anunciosPermitidos, CONFIG_PADRAO } from '../js/config.js';
import { DESLIGADO, normalizar } from '../js/anuncios.js';
import { Favoritos } from '../js/favoritos.js';
import { CARTOES_CAA, filtrarCanaisKids, conferirPortao } from '../js/kids.js';

class Mem { constructor() { this.m = new Map(); } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.m.set(k, String(v)); } removeItem(k) { this.m.delete(k); } }

test('escolherIdioma: parâmetro > navegador > padrão', () => {
  assert.equal(escolherIdioma('?lang=es', ['pt-BR']), 'es');
  assert.equal(escolherIdioma('', ['es-AR']), 'es');
  assert.equal(escolherIdioma('?lang=fr', ['de-DE']), 'pt-BR');
  assert.deepEqual(IDIOMAS, ['pt-BR', 'es', 'en']);
  assert.equal(escolherIdioma('', ['en-GB']), 'en');
});

test('traduzir com fallback e interpolação', () => {
  const dic = { a: { b: 'Olá {nome}' } };
  assert.equal(traduzir(dic, 'a.b', { nome: 'Ana' }), 'Olá Ana');
  assert.equal(traduzir(dic, 'x.y', {}, { x: { y: 'reserva' } }), 'reserva');
  assert.equal(traduzir(dic, 'nada'), 'nada');
  assert.equal(traduzir({ a: '' }, 'a', {}, { a: 'pt' }), 'pt');
});

test('carregarGrade usa cache quando ETag não mudou', async () => {
  const st = new Mem();
  let gets = 0;
  const fetchFalso = async (url, op = {}) => {
    if (op.method === 'HEAD') return { ok: true, headers: new Map([['etag', '"v1"']]) };
    gets++;
    return { ok: true, headers: new Map([['etag', '"v1"']]), json: async () => ({ versao: 1 }) };
  };
  const a = await carregarGrade('g.json', { fetch: fetchFalso, storage: st });
  const b = await carregarGrade('g.json', { fetch: fetchFalso, storage: st });
  assert.deepEqual(a, { versao: 1 }); assert.deepEqual(b, { versao: 1 });
  assert.equal(gets, 1);
});

test('carregarGrade baixa de novo com ETag diferente e cai no cache offline', async () => {
  const st = new Mem();
  st.setItem('sintoniza:grade', JSON.stringify({ etag: '"v1"', dados: { versao: 1 } }));
  const novo = async (url, op = {}) => ({ ok: true, headers: new Map([['etag', '"v2"']]), json: async () => ({ versao: 2 }) });
  assert.equal((await carregarGrade('g.json', { fetch: novo, storage: st })).versao, 2);
  const offline = async () => { throw new Error('rede'); };
  assert.equal((await carregarGrade('g.json', { fetch: offline, storage: st })).versao, 2);
});

test('anúncios desligados por padrão e nunca no kids', () => {
  assert.equal(CONFIG_PADRAO.anuncios, 'api/anuncios');
  assert.equal(anunciosPermitidos(DESLIGADO, false), false);
  const on = normalizar({ ligado: true, redes: { amazon: { ligada: true, tag: 'sintoniza-20' } }, espacos: { guia: 'amazon' } });
  assert.equal(anunciosPermitidos(on, false), true);
  assert.equal(anunciosPermitidos(on, true), false);
  assert.equal(anunciosPermitidos(normalizar({ ...on, espacos: {} }), false), false, 'nenhum espaço com rede');
});

test('favoritos persistem', () => {
  const st = new Mem();
  const f = new Favoritos(st);
  f.alternar('dev'); f.alternar('lofi'); f.alternar('dev');
  assert.deepEqual(new Favoritos(st).lista(), ['lofi']);
});

test('kids: só canais kids, CAA com frases e portão', () => {
  const c = filtrarCanaisKids([{ id: 'a', kids: true, numero: 100 }, { id: 'b', kids: false }]);
  assert.deepEqual(c.map(x => x.id), ['a']);
  assert.ok(CARTOES_CAA.length >= 5);
  for (const k of CARTOES_CAA) assert.ok(k.id && k.emoji);
  assert.equal(conferirPortao({ a: 3, b: 4 }, '7'), true);
  assert.equal(conferirPortao({ a: 3, b: 4 }, '8'), false);
});

test('es.json tem as mesmas chaves que pt-BR.json', async () => {
  const fs = await import('node:fs');
  const ler = (f) => JSON.parse(fs.readFileSync(new URL(`../i18n/${f}`, import.meta.url), 'utf8'));
  const chaves = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? chaves(v, `${p}${k}.`) : [`${p}${k}`]));
  const es = new Set(chaves(ler('es.json')));
  const faltam = chaves(ler('pt-BR.json')).filter((k) => !es.has(k));
  assert.deepEqual(faltam, []);
});

test('carregarGrade: offline e sem cache usa a grade reserva (embutida no app); com cache, o cache vence', async () => {
  const pedidos = [];
  const f = async (url) => { pedidos.push(url); if (url === 'remota.json') throw new Error('offline'); return { ok: true, headers: new Map(), json: async () => ({ embutida: true }) }; };
  assert.deepEqual(await carregarGrade('remota.json', { fetch: f, storage: new Mem(), reserva: 'data/grade.json' }), { embutida: true });
  assert.deepEqual(pedidos, ['remota.json', 'data/grade.json']);
  const st = new Mem(); st.setItem('sintoniza:grade', JSON.stringify({ etag: null, dados: { cache: true } }));
  assert.deepEqual(await carregarGrade('remota.json', { fetch: f, storage: st, reserva: 'data/grade.json' }), { cache: true });
  // erro HTTP também cai na reserva; reserva falhando relança o erro original
  const f500 = async (url) => (url === 'remota.json' ? { ok: false, status: 500 } : { ok: false, status: 404 });
  await assert.rejects(carregarGrade('remota.json', { fetch: f500, storage: new Mem(), reserva: 'data/grade.json' }), /HTTP 500/);
  await assert.rejects(carregarGrade('remota.json', { fetch: f500, storage: new Mem() }), /HTTP 500/);
});
