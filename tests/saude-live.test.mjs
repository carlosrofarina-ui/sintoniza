import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pontoAtual, programacao, emLive, pularFalhas, ERROS_PULAR } from '../js/agenda.js';
import { filtrarCanaisKids } from '../js/kids.js';
import { linhasSaude, resumoSaude } from '../js/saude.js';

const epoca = Date.UTC(2026, 0, 1);
const eps = [{ videoId: 'a', duracao: 100 }, { videoId: 'b', duracao: 50 }, { videoId: 'c', duracao: 150 }];

test('deslocamento do canal desloca a programação (mesma fórmula do monitor)', () => {
  const p = pontoAtual({ episodios: eps, deslocamento: 20 }, epoca, epoca + 120_000);
  assert.equal(p.episodio.videoId, 'b'); // 120 s - 20 s de deslocamento = início de b
  assert.equal(p.startSeconds, 0);
});

test('live no ar: ponto sem startSeconds e EPG com blocos estáveis marcados ao vivo', () => {
  const c = { episodios: eps, live: { noAr: true, videoId: 'LIVE', titulo: 'radio', canal: 'Lofi Girl' } };
  assert.ok(emLive(c));
  const p = pontoAtual(c, epoca, epoca + 5000);
  assert.equal(p.live, true);
  assert.equal(p.startSeconds, undefined);
  assert.equal(p.episodio.videoId, 'LIVE');
  const b1 = programacao(c, epoca, epoca + 3_600_000, epoca + 7_200_000);
  const b2 = programacao(c, epoca, epoca + 3_700_000, epoca + 7_200_000);
  assert.equal(b1.length, 1);
  assert.equal(b1[0].inicio, b2[0].inicio);
  assert.ok(b1[0].live);
});

test('live que caiu (falhou no player ou fora do ar) volta para a programação gravada', () => {
  assert.equal(emLive({ episodios: eps, live: { noAr: false, videoId: 'X' } }), false);
  const c = { episodios: eps, live: { noAr: true, videoId: 'X', falhou: true } };
  assert.equal(emLive(c), false);
  assert.equal(pontoAtual(c, epoca, epoca).episodio.videoId, 'a');
});

test('pularFalhas vai ao próximo item válido desde o início; null se o canal inteiro falhou', () => {
  const c = { episodios: eps };
  const agora = epoca + 10_000;
  const p = pontoAtual(c, epoca, agora);
  const q = pularFalhas(c, p, new Set(['a']), agora);
  assert.equal(q.episodio.videoId, 'b');
  assert.equal(q.startSeconds, 0);
  assert.equal(q.inicioMs, agora);
  assert.equal(q.proximo.videoId, 'c');
  assert.equal(pularFalhas(c, p, new Set(), agora), p);
  assert.equal(pularFalhas(c, p, new Set(['a', 'b', 'c']), agora), null);
  assert.deepEqual([...ERROS_PULAR].sort((x, y) => x - y), [2, 5, 100, 101, 150, 153]);
});

test('modo kids: só a faixa infantil 1xx (kids: true)', () => {
  const r = filtrarCanaisKids([{ id: 'a', kids: true, numero: 100 }, { id: 'b', kids: true, numero: 102 },
    { id: 'c', kids: true, numero: 300 }, { id: 'd', kids: false, numero: 101 }, { id: 'e', kids: true, numero: 103 },
    { id: 'f', kids: true, numero: 199 }, { id: 'g', kids: true, numero: 200 }, { id: 'h', kids: true, numero: 99 }]);
  assert.deepEqual(r.map((c) => c.id), ['a', 'b', 'e', 'f']);
});

test('saúde: linhas ordenadas por número e resumo por estado', () => {
  const st = { canais: {
    z: { numero: 600, nome: 'Z', estado: 'fora', horasDisponiveis: 0, live: 'n/a', ultimaChecagem: '2026-12-05T10:00:00Z' },
    a: { numero: 100, nome: 'A', estado: 'ok', horasDisponiveis: 24.1, live: 'no_ar', ultimaChecagem: '2026-12-05T10:00:00Z' },
  } };
  assert.deepEqual(linhasSaude(st).map((l) => l.id), ['a', 'z']);
  assert.deepEqual(resumoSaude(st), { ok: 1, instavel: 0, fora: 1 });
});
