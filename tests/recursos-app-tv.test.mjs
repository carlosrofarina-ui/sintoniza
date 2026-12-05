import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectarTV, detectarNativo, proximoEspacial, corDoTema, MQ_TV, COR_TEMA } from '../js/recursos/app-tv.js';

test('detectarTV: ?tv=1 força, ?tv=0 desliga', () => {
  assert.equal(detectarTV({ search: '?tv=1' }), true);
  assert.equal(detectarTV({ search: '?tv=0', casa: () => true }), false);
});
test('detectarTV: ponteiro grosso + tela larga, só sem toque', () => {
  const casa = (q) => q === MQ_TV;
  assert.equal(detectarTV({ casa, toques: 0 }), true);
  assert.equal(detectarTV({ casa, toques: 5 }), false); // tablet
  assert.equal(detectarTV({ casa: () => false }), false);
  assert.equal(MQ_TV, '(pointer: coarse) and (min-width: 960px)');
});
test('detectarNativo: só com Capacitor nativo; no navegador é no-op', () => {
  assert.equal(detectarNativo({}), false);
  assert.equal(detectarNativo({ Capacitor: { isNativePlatform: () => false } }), false);
  assert.equal(detectarNativo({ Capacitor: { isNativePlatform: () => true } }), true);
  assert.equal(detectarNativo({ Capacitor: { isNativePlatform() { throw new Error('x'); } } }), false);
});
test('corDoTema: barra de status acompanha o tema', () => {
  assert.equal(corDoTema(true), COR_TEMA.escuro); assert.equal(corDoTema(false), COR_TEMA.claro);
});

const R = (x, y, w = 100, h = 50) => ({ x, y, w, h });
test('proximoEspacial: prefere o alinhado na direção', () => {
  const o = R(100, 100);
  const c = [R(300, 100), R(220, 400), R(100, 0), R(0, 100), R(100, 300)];
  assert.equal(proximoEspacial(o, c, 'direita'), 0);
  assert.equal(proximoEspacial(o, c, 'esquerda'), 3);
  assert.equal(proximoEspacial(o, c, 'cima'), 2);
  assert.equal(proximoEspacial(o, c, 'baixo'), 4);
});
test('proximoEspacial: nada na direção → -1', () => {
  assert.equal(proximoEspacial(R(0, 0), [R(0, 200)], 'cima'), -1);
});
test('proximoEspacial: elemento largo logo abaixo vence um estreito distante e alinhado', () => {
  assert.equal(proximoEspacial(R(500, 0), [R(500, 600), R(0, 80, 1200, 300)], 'baixo'), 1);
});
test('proximoEspacial: na mesma faixa, o vizinho distante vence o próximo na diagonal (CH+ ← CH−)', () => {
  const chMais = R(1500, 600, 300, 80);
  assert.equal(proximoEspacial(chMais, [R(1300, 700, 60, 48), R(0, 600, 300, 80)], 'esquerda'), 1);
});
