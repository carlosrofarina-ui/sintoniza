import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MEIA_HORA, alinharMeiaHora, marcas, posicao, estadoBloco, progresso, diasGuia, inicioDoDia, faixaVisivel, blocoNoTempo } from '../js/grade-tempo.js';

const H = 3600_000, M = 60_000;
const base = new Date(2026, 11, 5, 0, 0, 0).getTime(); // meia-noite local

test('alinharMeiaHora arredonda para baixo em múltiplos de 30 min (hora local)', () => {
  assert.equal(alinharMeiaHora(base + 10 * H + 47 * M), base + 10 * H + 30 * M);
  assert.equal(alinharMeiaHora(base + 10 * H), base + 10 * H);
  assert.equal(MEIA_HORA, 30 * M);
});

test('marcas a cada 30 min cobrindo a janela', () => {
  const m = marcas(base + 9 * H + 5 * M, base + 10 * H + 31 * M);
  assert.deepEqual(m, [base + 9 * H + 30 * M, base + 10 * H, base + 10 * H + 30 * M]);
});

test('posicao: largura proporcional à duração, relativa ao início do dia', () => {
  const p = posicao({ inicio: base + H, fim: base + H + 30 * M }, base, base + 24 * H, 4);
  assert.deepEqual(p, { x: 240, w: 120 });
});

test('posicao recorta blocos que cruzam as bordas do dia', () => {
  assert.deepEqual(posicao({ inicio: base - 10 * M, fim: base + 20 * M }, base, base + 24 * H, 2), { x: 0, w: 40 });
  assert.deepEqual(posicao({ inicio: base + 24 * H - 5 * M, fim: base + 24 * H + 5 * M }, base, base + 24 * H, 2), { x: 2870, w: 10 });
  assert.equal(posicao({ inicio: base + 25 * H, fim: base + 26 * H }, base, base + 24 * H, 2), null);
});

test('estadoBloco e progresso', () => {
  const b = { inicio: base + H, fim: base + 2 * H };
  assert.equal(estadoBloco(b, base), 'futuro');
  assert.equal(estadoBloco(b, base + 90 * M), 'atual');
  assert.equal(estadoBloco(b, base + 2 * H), 'passado');
  assert.equal(progresso(b, base + 90 * M), 0.5);
  assert.equal(progresso(b, base), 0);
  assert.equal(progresso(b, base + 5 * H), 1);
});

test('inicioDoDia e diasGuia: hoje + 2 dias com nome via Intl', () => {
  const agora = base + 15 * H;
  assert.equal(inicioDoDia(agora), base);
  const d = diasGuia(agora, 'pt-BR', 'Hoje');
  assert.equal(d.length, 3);
  assert.equal(d[0].rotulo, 'Hoje');
  assert.equal(d[0].inicioMs, base);
  assert.equal(d[1].inicioMs, inicioDoDia(base + 30 * H));
  assert.equal(d[1].fimMs, d[2].inicioMs);
  const esperado = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: 'numeric' }).format(new Date(d[1].inicioMs));
  assert.equal(d[1].rotulo, esperado);
});

test('faixaVisivel: só as linhas na tela, com folga', () => {
  assert.deepEqual(faixaVisivel(0, 300, 60, 100, 2), { de: 0, ate: 7 });
  assert.deepEqual(faixaVisivel(600, 300, 60, 100, 2), { de: 8, ate: 17 });
  assert.deepEqual(faixaVisivel(5800, 300, 60, 100, 2), { de: 94, ate: 100 });
});

test('blocoNoTempo acha o bloco que contém um instante', () => {
  const blocos = [{ inicio: 0, fim: 10 }, { inicio: 10, fim: 30 }];
  assert.equal(blocoNoTempo(blocos, 10), 1);
  assert.equal(blocoNoTempo(blocos, 5), 0);
  assert.equal(blocoNoTempo(blocos, 40), 1);
  assert.equal(blocoNoTempo([], 5), -1);
});

test('diasGuia: folgaFimMs estende "hoje" em volta da meia-noite (TV centraliza o agora)', () => {
  const agora = new Date(2026, 11, 5, 23, 50).getTime();
  const [hoje, amanha] = diasGuia(agora, 'pt-BR', 'Hoje', 3, 3 * 3600_000);
  assert.equal(hoje.fimMs, agora + 3 * 3600_000);
  assert.equal(amanha.inicioMs, inicioDoDia(agora + 3600_000)); // abas seguintes inalteradas
  const cedo = new Date(2026, 11, 5, 10, 0).getTime();
  assert.equal(diasGuia(cedo, 'pt-BR', 'Hoje', 3, 3 * 3600_000)[0].fimMs, inicioDoDia(cedo + 86_400_000)); // sem efeito longe da meia-noite
  const madrugada = new Date(2026, 11, 6, 0, 20).getTime();
  assert.equal(diasGuia(madrugada, 'pt-BR', 'Hoje', 3, 3 * 3600_000)[0].inicioMs, madrugada - 3 * 3600_000);
  assert.equal(diasGuia(cedo, 'pt-BR', 'Hoje', 3, 3 * 3600_000)[0].inicioMs, inicioDoDia(cedo));
  assert.deepEqual(diasGuia(agora, 'pt-BR', 'Hoje').map((d) => d.fimMs), diasGuia(agora, 'pt-BR', 'Hoje', 3, 0).map((d) => d.fimMs));
});
