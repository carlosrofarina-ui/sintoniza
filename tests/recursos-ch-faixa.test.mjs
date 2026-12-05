import { test } from 'node:test';
import assert from 'node:assert/strict';
import { vizinhos, varsLegenda, lerLegendas, gravarLegendas, CHAVE_LEGENDAS } from '../js/recursos/ch-faixa.js';

const C = [1, 2, 3].map((n) => ({ id: `c${n}`, numero: n, nome: `Canal ${n}` }));

test('vizinhos: anterior/próximo com volta circular', () => {
  assert.deepEqual(vizinhos(C, C[1]), { anterior: C[0], proximo: C[2] });
  assert.deepEqual(vizinhos(C, C[0]), { anterior: C[2], proximo: C[1] });
  assert.deepEqual(vizinhos(C, C[2]), { anterior: C[1], proximo: C[0] });
});
test('vizinhos: lista vazia/um canal/atual ausente', () => {
  assert.deepEqual(vizinhos([], null), { anterior: null, proximo: null });
  assert.deepEqual(vizinhos([C[0]], C[0]), { anterior: null, proximo: null });
  assert.deepEqual(vizinhos(C, { id: 'x' }), { anterior: C[2], proximo: C[0] });
});
test('varsLegenda: idioma da interface e desligada por padrão', () => {
  assert.deepEqual(varsLegenda('pt-BR', false), { hl: 'pt-BR', cc_lang_pref: 'pt', cc_load_policy: 0 });
  assert.deepEqual(varsLegenda('es', true), { hl: 'es', cc_lang_pref: 'es', cc_load_policy: 1 });
  assert.equal(varsLegenda('pt-BR').cc_load_policy, 0);
});
test('preferência de legenda: lembrada, padrão desligada, storage com erro não quebra', () => {
  const m = new Map(); const st = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  assert.equal(lerLegendas(st), false);
  gravarLegendas(st, true); assert.equal(m.get(CHAVE_LEGENDAS), '1'); assert.equal(lerLegendas(st), true);
  gravarLegendas(st, false); assert.equal(lerLegendas(st), false);
  const ruim = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } };
  assert.equal(lerLegendas(ruim), false); gravarLegendas(ruim, true);
  assert.equal(lerLegendas(null), false);
});
