import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Retomador, progressoSegurar, SEGURAR_MS, RETOMAR_MS, ESTADO } from '../js/recursos/trava-kids.js';

function relogio() {
  const fila = new Map(); let id = 0;
  return { fila, agendar: (fn, ms) => { fila.set(++id, { fn, ms }); return id; }, cancelar: (i) => fila.delete(i),
    disparar() { for (const [i, { fn }] of [...fila]) { fila.delete(i); fn(); } } };
}

test('constantes: segurar 3 s, retomar ~1 s', () => { assert.equal(SEGURAR_MS, 3000); assert.equal(RETOMAR_MS, 1000); });

test('pausado com trava ativa: retoma com playVideo após ~1 s', () => {
  const r = relogio(); let tocou = 0;
  const ret = new Retomador({ retomar: () => tocou++, agendar: r.agendar, cancelar: r.cancelar, travado: () => true });
  ret.aoEstado(ESTADO.PAUSADO);
  assert.equal(r.fila.size, 1); assert.equal([...r.fila.values()][0].ms, 1000); assert.equal(tocou, 0);
  r.disparar(); assert.equal(tocou, 1);
});

test('sem trava: pausa é respeitada', () => {
  const r = relogio(); let tocou = 0;
  const ret = new Retomador({ retomar: () => tocou++, agendar: r.agendar, cancelar: r.cancelar, travado: () => false });
  ret.aoEstado(ESTADO.PAUSADO); r.disparar(); assert.equal(tocou, 0);
});

test('voltou a tocar, terminou (programação segue) ou trava desligada antes do prazo: não retoma', () => {
  for (const depois of [ESTADO.TOCANDO, ESTADO.TERMINADO]) {
    const r = relogio(); let tocou = 0;
    const ret = new Retomador({ retomar: () => tocou++, agendar: r.agendar, cancelar: r.cancelar, travado: () => true });
    ret.aoEstado(ESTADO.PAUSADO); ret.aoEstado(depois); r.disparar(); assert.equal(tocou, 0, String(depois));
  }
  const r = relogio(); let tocou = 0, trava = true;
  const ret = new Retomador({ retomar: () => tocou++, agendar: r.agendar, cancelar: r.cancelar, travado: () => trava });
  ret.aoEstado(ESTADO.PAUSADO); trava = false; r.disparar(); assert.equal(tocou, 0);
});

test('pausas repetidas não acumulam agendamentos', () => {
  const r = relogio();
  const ret = new Retomador({ retomar: () => {}, agendar: r.agendar, cancelar: r.cancelar, travado: () => true });
  ret.aoEstado(ESTADO.PAUSADO); ret.aoEstado(ESTADO.PAUSADO); assert.equal(r.fila.size, 1);
});

test('progresso de segurar: 0..1, limitado', () => {
  assert.equal(progressoSegurar(1000, 1000), 0);
  assert.equal(progressoSegurar(1000, 2500), 0.5);
  assert.equal(progressoSegurar(1000, 9000), 1);
  assert.equal(progressoSegurar(1000, 500), 0);
});
