import { test } from 'node:test';
import assert from 'node:assert/strict';
import { acaoTecla, rotuloBotao } from '../js/recursos/cinema-logica.js';

const campo = { closest: (s) => (s.includes('input') ? {} : null) };
test('Esc sai só com o modo ativo', () => {
  assert.equal(acaoTecla({ key: 'Escape' }, true), 'sair');
  assert.equal(acaoTecla({ key: 'Escape' }, false), null);
});
test('Alt+Shift+C alterna, exceto em campo de texto ou com Ctrl/Meta', () => {
  const e = { key: 'C', code: 'KeyC', altKey: true, shiftKey: true };
  assert.equal(acaoTecla(e, false), 'alternar');
  assert.equal(acaoTecla({ ...e, target: campo }, false), null);
  assert.equal(acaoTecla({ ...e, ctrlKey: true }, false), null);
  assert.equal(acaoTecla({ key: 'c', code: 'KeyC' }, false), null);
});
test('rótulo e aria-pressed seguem o estado', () => {
  assert.deepEqual(rotuloBotao(true), { chave: 'player.cinemaSair', pressed: 'true' });
  assert.deepEqual(rotuloBotao(false), { chave: 'player.cinema', pressed: 'false' });
});
