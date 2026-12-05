import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pontoAtual, programacao, duracaoTotal } from '../js/agenda.js';

const canal = { episodios: [
  { videoId: 'a', duracao: 100 }, { videoId: 'b', duracao: 50 }, { videoId: 'c', duracao: 150 },
]};
const epoca = Date.UTC(2026, 0, 1);

test('duracaoTotal soma episódios válidos', () => {
  assert.equal(duracaoTotal(canal), 300);
});

test('pontoAtual no início da época', () => {
  const p = pontoAtual(canal, epoca, epoca);
  assert.equal(p.episodio.videoId, 'a');
  assert.equal(p.startSeconds, 0);
  assert.equal(p.restante, 100);
});

test('pontoAtual no meio do segundo episódio', () => {
  const p = pontoAtual(canal, epoca, epoca + 120_000);
  assert.equal(p.episodio.videoId, 'b');
  assert.equal(p.startSeconds, 20);
  assert.equal(p.indice, 1);
});

test('pontoAtual dá a volta (módulo)', () => {
  const p = pontoAtual(canal, epoca, epoca + (300 * 7 + 160) * 1000);
  assert.equal(p.episodio.videoId, 'c');
  assert.equal(p.startSeconds, 10);
});

test('pontoAtual antes da época ainda é válido', () => {
  const p = pontoAtual(canal, epoca, epoca - 10_000);
  assert.equal(p.episodio.videoId, 'c');
  assert.equal(p.startSeconds, 140);
});

test('pontoAtual ignora episódios não incorporáveis', () => {
  const c = { episodios: [{ videoId: 'x', duracao: 100, embeddable: false }, { videoId: 'y', duracao: 60 }] };
  assert.equal(pontoAtual(c, epoca, epoca + 10_000).episodio.videoId, 'y');
});

test('pontoAtual retorna null sem episódios', () => {
  assert.equal(pontoAtual({ episodios: [] }, epoca, epoca), null);
});

test('programacao lista blocos cobrindo a janela', () => {
  const lista = programacao(canal, epoca, epoca + 90_000, epoca + 400_000);
  assert.deepEqual(lista.map(b => b.episodio.videoId), ['a', 'b', 'c', 'a']);
  assert.equal(lista[0].inicio, epoca);
  assert.equal(lista[1].inicio, epoca + 100_000);
  assert.equal(lista[3].fim, epoca + 400_000);
});
