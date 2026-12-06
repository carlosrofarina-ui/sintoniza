// nativo:widget — resumo para o widget da tela inicial (Android) e gravação pelo plugin Widget.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resumoWidget, agoraEDepois, criarWidget, VERSAO_RESUMO } from '../js/nativo/widget.js';
import { montarNativo } from '../js/nativo/index.js';

const EPOCA = Date.UTC(2026, 0, 1);
const canal = { id: 'dev', numero: 301, nome: 'Dev & Código', episodios: [
  { videoId: 'aaaaaaaaaaa', titulo: 'Primeiro', canal: 'X', duracao: 600 },
  { videoId: 'bbbbbbbbbbb', titulo: 'Segundo '.repeat(20), canal: 'Y', duracao: 1200 },
] };

test('resumo: canal, link, programa no ar primeiro e seguintes em ordem', () => {
  const agora = EPOCA + 300_000; // 5 min dentro do 1º
  const r = resumoWidget(canal, EPOCA, agora);
  assert.equal(r.v, VERSAO_RESUMO);
  assert.deepEqual(r.canal, { id: 'dev', numero: 301, nome: 'Dev & Código' });
  assert.equal(r.link, 'sintoniza://canal/301');
  assert.equal(r.programas[0].titulo, 'Primeiro');
  assert.equal(r.programas[0].inicio, EPOCA);
  assert.equal(r.programas[0].fim, EPOCA + 600_000);
  assert.equal(r.programas[1].inicio, r.programas[0].fim);
  assert.ok(r.programas.length <= 16 && r.programas.length > 2);
  assert.ok(r.programas[1].titulo.length <= 80 && r.programas[1].titulo.endsWith('…'), 'título longo é cortado');
  assert.ok(JSON.stringify(r).length < 4000, 'resumo pequeno');
});

test('resumo: cobre as próximas 12 h no máximo', () => {
  const longo = { ...canal, episodios: [{ videoId: 'ccccccccccc', titulo: 'Longo', canal: 'Z', duracao: 4 * 3600 }] };
  const r = resumoWidget(longo, EPOCA, EPOCA);
  assert.equal(r.programas.length, 3, '0–4h, 4–8h, 8–12h');
});

test('resumo: live vira bloco marcado; sem programação → null', () => {
  const live = { id: 'ao', numero: 402, nome: 'Ao vivo', live: { videoId: 'ddddddddddd', titulo: 'Rádio' } };
  const r = resumoWidget(live, EPOCA, EPOCA + 1000);
  if (r) assert.equal(r.programas[0].live, true);
  assert.equal(resumoWidget({ ...canal, episodios: [] }, EPOCA, EPOCA), null);
  assert.equal(resumoWidget(null, EPOCA, EPOCA), null);
  assert.equal(resumoWidget(canal, NaN, EPOCA), null);
});

test('agoraEDepois: avança pelo horário sem o app (regra do widget nativo)', () => {
  const r = resumoWidget(canal, EPOCA, EPOCA + 1000);
  assert.equal(agoraEDepois(r, EPOCA + 1000).agora.titulo, 'Primeiro');
  const depois = agoraEDepois(r, EPOCA + 700_000);
  assert.equal(depois.agora.inicio, EPOCA + 600_000);
  assert.equal(depois.depois.inicio, EPOCA + 1_800_000);
  assert.deepEqual(agoraEDepois(r, EPOCA + 13 * 3600_000), { agora: null, depois: null }, 'resumo vencido → "abra o app"');
  assert.deepEqual(agoraEDepois(null, 0), { agora: null, depois: null });
});

test('criarWidget: grava JSON no plugin, sem repetir o mesmo programa; no navegador é no-op', async () => {
  const chamadas = [];
  const w = criarWidget({ salvar: async (a) => { chamadas.push(a); } });
  const r = resumoWidget(canal, EPOCA, EPOCA + 1000);
  await w.gravar(r); await w.gravar(r);
  assert.equal(chamadas.length, 1);
  assert.deepEqual(JSON.parse(chamadas[0].resumo), r);
  await w.gravar(resumoWidget(canal, EPOCA, EPOCA + 700_000));
  assert.equal(chamadas.length, 2, 'programa novo grava de novo');
  await w.gravar(null);
  assert.equal(chamadas.length, 2);
  const web = criarWidget(null);
  assert.equal(web.disponivel, false);
  assert.equal(web.gravar(r), undefined);
  const falha = criarWidget({ salvar: async () => { throw new Error('x'); } });
  await falha.gravar(r); // nunca lança
});

test('montarNativo expõe widget (no navegador indisponível)', () => {
  const n = montarNativo({ t: (k) => k, sintonizar() {}, canais: () => [], cap: undefined });
  assert.equal(n.widget.disponivel, false);
  const cap = { isNativePlatform: () => true, Plugins: { Widget: { salvar: async () => {} }, App: { addListener() {}, getLaunchUrl: async () => null } } };
  assert.equal(montarNativo({ t: (k) => k, sintonizar() {}, canais: () => [], cap }).widget.disponivel, true);
});
