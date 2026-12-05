import { test } from 'node:test';
import assert from 'node:assert/strict';
import { obterAudiencia, AUDIENCIA_MIN, AUDIENCIA_MAX, INTERVALO_MS, JANELA_MS } from '../js/recursos/audiencia.js';
import { canalPorNumero, sortearCanal, BufferNumerico, setasTrocamCanal, emCampoDeTexto } from '../js/recursos/zapping.js';

const IDS = ['kids', 'curiosos', 'dev', 'tech', 'ciencia', 'science', 'lofi', 'acustico', 'x', 'canal-muito-longo-123'];
const T0 = Date.parse('2026-12-05T10:00:00Z');

test('audiência: sempre inteiro dentro de 4..103', () => {
  assert.equal(AUDIENCIA_MIN, 4); assert.equal(AUDIENCIA_MAX, 103);
  for (const id of IDS) for (let i = 0; i < 6000; i++) {
    const v = obterAudiencia(id, T0 + i * 7_777);
    assert.ok(Number.isInteger(v) && v >= 4 && v <= 103, `${id} → ${v}`);
  }
  for (const agora of [0, -1, 8.64e15, NaN]) { const v = obterAudiencia('dev', agora); assert.ok(v >= 4 && v <= 103); }
  assert.ok(obterAudiencia('', T0) >= 4);
});

test('audiência: determinística (mesmo canal+instante → mesmo valor, sobrevive a recarregar)', () => {
  for (const id of IDS) assert.equal(obterAudiencia(id, T0 + 123_456), obterAudiencia(id, T0 + 123_456));
});

test('audiência: constante dentro do intervalo de atualização (10–20 s)', () => {
  assert.ok(INTERVALO_MS >= 10_000 && INTERVALO_MS <= 20_000);
  const ini = Math.floor(T0 / INTERVALO_MS) * INTERVALO_MS;
  for (const id of IDS) assert.equal(obterAudiencia(id, ini), obterAudiencia(id, ini + INTERVALO_MS - 1));
});

test('audiência: variação suave de no máximo 3 entre atualizações e estável na janela', () => {
  assert.ok(JANELA_MS >= 3 * 60_000);
  for (const id of IDS) {
    let mudou = 0;
    for (let i = 0; i < 2000; i++) {
      const a = obterAudiencia(id, T0 + i * INTERVALO_MS), b = obterAudiencia(id, T0 + (i + 1) * INTERVALO_MS);
      assert.ok(Math.abs(a - b) <= 3, `${id}: ${a}→${b}`);
      if (a !== b) mudou++;
    }
    assert.ok(mudou > 1000, `${id} deveria variar com frequência (${mudou})`);
  }
});

test('audiência: canais diferentes têm valores diferentes e cobrem a faixa', () => {
  const agora = IDS.map((id) => obterAudiencia(id, T0));
  assert.ok(new Set(agora).size >= 5);
  const todos = [];
  for (const id of IDS) for (let i = 0; i < 3000; i++) todos.push(obterAudiencia(id, T0 + i * 60_000));
  assert.ok(Math.min(...todos) <= 12 && Math.max(...todos) >= 95, `${Math.min(...todos)}..${Math.max(...todos)}`);
});

const CANAIS = [{ id: 'kids', numero: 100, categoria: 'kids' }, { id: 'dev', numero: 200, categoria: 'tech' }, { id: 'tech', numero: 201, categoria: 'tech' }, { id: 'lofi', numero: 400, categoria: 'musica' }];

test('canalPorNumero: acha pelo número; inexistente → null', () => {
  assert.equal(canalPorNumero(CANAIS, '201').id, 'tech');
  assert.equal(canalPorNumero(CANAIS, 200).id, 'dev');
  assert.equal(canalPorNumero(CANAIS, '999'), null);
  assert.equal(canalPorNumero(CANAIS, ''), null);
});

test('sortearCanal: nunca repete o atual e respeita a lista filtrada', () => {
  const tech = CANAIS.filter((c) => c.categoria === 'tech');
  for (let i = 0; i < 200; i++) {
    const c = sortearCanal(tech, CANAIS, 'dev');
    assert.equal(c.id, 'tech');
    const d = sortearCanal(CANAIS, CANAIS, 'lofi');
    assert.notEqual(d.id, 'lofi');
  }
  assert.equal(sortearCanal(CANAIS, CANAIS, 'dev', () => 0).id, 'kids');
  assert.equal(sortearCanal(CANAIS, CANAIS, 'dev', () => 0.999).id, 'lofi');
});

test('sortearCanal: filtro sem outra opção cai para todos; um canal só → null', () => {
  const s = sortearCanal([CANAIS[0]], CANAIS, 'kids');
  assert.ok(s && s.id !== 'kids');
  assert.ok(sortearCanal([], CANAIS, 'dev').id !== 'dev');
  assert.equal(sortearCanal([CANAIS[0]], [CANAIS[0]], 'kids'), null);
});

test('BufferNumerico: confirma após a espera de ~1,5 s; reinicia a cada dígito', () => {
  const timers = []; let confirmado = null; const vistos = [];
  const b = new BufferNumerico({ esperaMs: 1500, aoMudar: (s) => vistos.push(s), aoConfirmar: (n) => { confirmado = n; },
    agendar: (fn, ms) => { timers.push({ fn, ms, vivo: true }); return timers.length - 1; }, cancelar: (i) => { timers[i].vivo = false; } });
  b.digito('2'); b.digito('0');
  assert.deepEqual(vistos, ['2', '20']);
  assert.equal(timers.filter((x) => x.vivo).length, 1);
  assert.equal(timers.at(-1).ms, 1500);
  assert.equal(confirmado, null);
  timers.at(-1).fn();
  assert.equal(confirmado, '20');
  assert.equal(b.valor, '');
});

test('BufferNumerico: 2-0-1 → 201 (3 dígitos confirmam na hora)', () => {
  let confirmado = null;
  const b = new BufferNumerico({ esperaMs: 1500, aoConfirmar: (n) => { confirmado = n; }, agendar: () => 1, cancelar: () => {} });
  b.digito('2'); b.digito('0'); b.digito('1');
  assert.equal(confirmado, '201');
  b.digito('9'); assert.equal(b.valor, '9');
});

// alvo falso com closest(seletor) sobre uma lista de "ancestrais" (cada um casa com os seletores dados)
const alvo = (...casam) => ({ closest: (sel) => (casam.some((c) => sel.split(',').map((x) => x.trim()).includes(c)) ? {} : null) });

test('setas: só trocam de canal na área do player ou em tela cheia; no resto rolam a página', () => {
  assert.equal(setasTrocamCanal(alvo('#player-area')), true);
  assert.equal(setasTrocamCanal(alvo()), false, 'body/página: rola');
  assert.equal(setasTrocamCanal(null), false);
  assert.equal(setasTrocamCanal(alvo(), { tela: 1 }), true, 'tela cheia');
  assert.equal(setasTrocamCanal(alvo('#player-area', 'select')), false, 'select do timer');
  assert.equal(setasTrocamCanal(alvo('input'), { tela: 1 }), false);
});

test('números: zapping fora de campos de texto', () => {
  assert.equal(emCampoDeTexto(alvo()), false);
  assert.equal(emCampoDeTexto(alvo('input')), true);
  assert.equal(emCampoDeTexto(alvo('textarea')), true);
  assert.equal(emCampoDeTexto(alvo('[contenteditable="true"]')), true);
});
