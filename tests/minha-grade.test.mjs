import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MinhaGrade, canaisDaGrade, chaveMinhaGrade } from '../js/minha-grade.js';

const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), m }; };
const C = (id, numero, categoria = 'tec') => ({ id, numero, nome: id, categoria });
const canais = [C('a', 100, 'kids'), C('b', 101, 'kids'), C('c', 200), C('d', 300)];

test('chave separada por idioma', () => {
  assert.equal(chaveMinhaGrade('pt-BR'), 'sintoniza:minha-grade:pt-BR');
  assert.notEqual(chaveMinhaGrade('pt-BR'), chaveMinhaGrade('es'));
});

test('adicionar, remover, mover e persistir', () => {
  const st = mem();
  const g = new MinhaGrade(st, 'pt-BR');
  g.adicionar('c'); g.adicionar('a'); g.adicionar('c');
  assert.deepEqual(g.ids, ['c', 'a']);
  g.mover('a', -1); assert.deepEqual(g.ids, ['a', 'c']);
  g.mover('a', -1); assert.deepEqual(g.ids, ['a', 'c'], 'não passa do topo');
  g.moverPara('c', 0); assert.deepEqual(g.ids, ['c', 'a']);
  g.ligar(true);
  const g2 = new MinhaGrade(st, 'pt-BR');
  assert.deepEqual(g2.ids, ['c', 'a']); assert.equal(g2.ligado, true);
  assert.deepEqual(new MinhaGrade(st, 'es').ids, [], 'ES não vê a grade PT');
  g2.remover('c'); assert.deepEqual(new MinhaGrade(st, 'pt-BR').ids, ['a']);
});

test('usar favoritos preserva a ordem já escolhida e acrescenta o resto', () => {
  const g = new MinhaGrade(mem(), 'es');
  g.adicionar('d'); g.usarFavoritos(['a', 'd', 'b']);
  assert.deepEqual(g.ids, ['d', 'a', 'b']);
});

test('canaisDaGrade: desligada ou vazia = todos; ligada = só os escolhidos, na ordem', () => {
  const g = new MinhaGrade(mem(), 'pt-BR');
  assert.equal(canaisDaGrade(canais, g), canais);
  g.ligar(true); assert.equal(canaisDaGrade(canais, g), canais, 'vazia não apaga a TV');
  g.adicionar('d'); g.adicionar('a'); g.adicionar('sumiu');
  assert.deepEqual(canaisDaGrade(canais, g).map((c) => c.id), ['d', 'a']);
  g.ligar(false); assert.equal(canaisDaGrade(canais, g), canais);
});

test('kids: só canais da lista kids, mesmo que a grade tenha outros', () => {
  const g = new MinhaGrade(mem(), 'pt-BR');
  ['c', 'b', 'd', 'a'].forEach((id) => g.adicionar(id)); g.ligar(true);
  const kids = canais.filter((c) => c.categoria === 'kids');
  assert.deepEqual(canaisDaGrade(kids, g).map((c) => c.id), ['b', 'a']);
  const g2 = new MinhaGrade(mem(), 'pt-BR'); g2.adicionar('c'); g2.ligar(true);
  assert.equal(canaisDaGrade(kids, g2), kids, 'sem canal kids na grade: volta à lista kids');
});

test('storage quebrado ou JSON inválido não derruba', () => {
  const st = { getItem: () => '{x', setItem: () => { throw new Error('cota'); } };
  const g = new MinhaGrade(st, 'pt-BR');
  assert.deepEqual(g.ids, []); g.adicionar('a'); assert.deepEqual(g.ids, ['a']);
  assert.deepEqual(new MinhaGrade(null, 'pt-BR').ids, []);
});
