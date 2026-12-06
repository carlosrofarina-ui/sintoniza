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

// Pedido do dono: CH± liberados com a trava, só entre canais kids, em ciclo.
import { teclaCanalTrava } from '../js/recursos/trava-kids.js';
import { filtrarCanaisKids } from '../js/kids.js';
test('trava: só setas/PageUp/PageDown trocam canal; números e o resto bloqueados', () => {
  assert.equal(teclaCanalTrava('ArrowUp'), 1); assert.equal(teclaCanalTrava('PageUp'), 1);
  assert.equal(teclaCanalTrava('ArrowDown'), -1); assert.equal(teclaCanalTrava('PageDown'), -1);
  for (const k of ['1', '0', 'Enter', 'ArrowLeft', 'f']) assert.equal(teclaCanalTrava(k), 0);
});
test('trava: ciclo de CH± fica só nos canais kids (nunca +14 nem não-kids)', () => {
  const canais = [{ numero: 100, kids: true }, { numero: 101, kids: true }, { numero: 102, kids: true, classificacao: '14' }, { numero: 200 }, { numero: 102, kids: true, id: 'ok' }];
  const lista = filtrarCanaisKids(canais);
  let i = 0; const vistos = new Set();
  for (let n = 0; n < 7; n++) { i = (i + 1 + lista.length) % lista.length; vistos.add(lista[i]); }
  assert.ok([...vistos].every((c) => c.kids && c.classificacao !== '14' && c.numero >= 100 && c.numero <= 199));
});
