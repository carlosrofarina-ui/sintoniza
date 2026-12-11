import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fase, adiar, lerTimer, gravarTimer, AVISO_MS, MAIS_MS, CHAVE_TIMER } from '../js/timer-dormir.js';

class Mem { constructor() { this.m = new Map(); } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.m.set(k, String(v)); } removeItem(k) { this.m.delete(k); } }
const MIN = 60_000;

test('fases: desligado, contando, aviso no último minuto, fim', () => {
  assert.equal(fase(0, 1000), 'off');
  assert.equal(fase(10 * MIN, 0), 'contando');
  assert.equal(fase(10 * MIN, 10 * MIN - AVISO_MS - 1), 'contando');
  assert.equal(fase(10 * MIN, 10 * MIN - AVISO_MS), 'aviso');
  assert.equal(fase(10 * MIN, 10 * MIN - 1), 'aviso');
  assert.equal(fase(10 * MIN, 10 * MIN), 'fim');
  assert.equal(AVISO_MS, MIN);
});

test('mais 15 min soma a partir do fim (ou de agora, se já passou)', () => {
  assert.equal(MAIS_MS, 15 * MIN);
  assert.equal(adiar(10 * MIN, 9.5 * MIN), 25 * MIN);
  assert.equal(adiar(10 * MIN, 12 * MIN), 27 * MIN);
});

test('sessão: grava, lê, descarta vencido ou inválido, limpa', () => {
  const s = new Mem();
  assert.equal(lerTimer(s, 0), null);
  gravarTimer(s, { fim: 30 * MIN, min: 30 });
  assert.deepEqual(lerTimer(s, MIN), { fim: 30 * MIN, min: 30 });
  assert.equal(lerTimer(s, 31 * MIN), null);
  s.setItem(CHAVE_TIMER, '{lixo'); assert.equal(lerTimer(s, 0), null);
  gravarTimer(s, null); assert.equal(s.getItem(CHAVE_TIMER), null);
  assert.equal(lerTimer(null, 0), null); gravarTimer(null, { fim: 1, min: 15 }); // sem storage: não quebra
});
