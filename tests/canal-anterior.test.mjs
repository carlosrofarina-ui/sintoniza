import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CanalAnterior, ehTeclaAnterior } from '../js/canal-anterior.js';

const c = (id) => ({ id });

test('sem histórico não há canal anterior', () => {
  const h = new CanalAnterior();
  assert.equal(h.anterior([c('a')]), null);
  h.registrar('a');
  assert.equal(h.anterior([c('a')]), null);
});

test('alterna entre os 2 últimos canais', () => {
  const h = new CanalAnterior();
  const lista = [c('a'), c('b'), c('x')];
  h.registrar('a'); h.registrar('b');
  assert.equal(h.anterior(lista).id, 'a');
  h.registrar('a'); // voltou
  assert.equal(h.anterior(lista).id, 'b');
});

test('ressintonizar o mesmo canal não apaga o anterior', () => {
  const h = new CanalAnterior();
  h.registrar('a'); h.registrar('b'); h.registrar('b');
  assert.equal(h.anterior([c('a'), c('b')]).id, 'a');
});

test('respeita a lista ativa (Minha grade / kids): fora dela não volta', () => {
  const h = new CanalAnterior();
  h.registrar('adulto'); h.registrar('kids1');
  assert.equal(h.anterior([c('kids1'), c('kids2')]), null);
});

test('teclas: Backspace e a tecla "último canal" do controle', () => {
  assert.ok(ehTeclaAnterior({ key: 'Backspace' }));
  assert.ok(ehTeclaAnterior({ key: 'MediaLast' }));
  assert.ok(ehTeclaAnterior({ key: 'Unidentified', keyCode: 229 }) === false);
  assert.ok(!ehTeclaAnterior({ key: 'Backspace', ctrlKey: true }));
  assert.ok(!ehTeclaAnterior({ key: 'a' }));
});
