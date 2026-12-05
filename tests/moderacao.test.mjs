import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filtrarCanaisKids } from '../js/kids.js';
import { eh14 } from '../js/classificacao.js';
import { filtradosCanal } from '../js/saude.js';

test('canal +14 nunca aparece no modo kids', () => {
  const r = filtrarCanaisKids([{ id: 'a', kids: true, numero: 100 }, { id: 'b', kids: true, numero: 101, classificacao: '14' },
    { id: 'c', kids: true, numero: 102, classificacao: 'livre' }]);
  assert.deepEqual(r.map((c) => c.id), ['a', 'c']);
});

test('eh14 só para classificacao "14"', () => {
  assert.equal(eh14({ classificacao: '14' }), true);
  assert.equal(eh14({ classificacao: 'livre' }), false);
  assert.equal(eh14({}), false);
  assert.equal(eh14(undefined), false);
});

test('saúde: filtrados por motivo, maiores primeiro, sem zeros', () => {
  assert.deepEqual(filtradosCanal({ filtrados: { palavra: 1, kidsNaoInfantil: 17, bloqueado: 0 } }).map((f) => [f.motivo, f.n]),
    [['kidsNaoInfantil', 17], ['palavra', 1]]);
  assert.deepEqual(filtradosCanal({}), []);
});
