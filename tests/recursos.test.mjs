import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Pomodoro, tituloFoco, lerPrefs, salvarPrefs, Tarefas, PREFS_PADRAO } from '../js/recursos/foco-logica.js';
import { Lembretes, ANTECEDENCIA_MS, proximoAtraso } from '../js/recursos/lembretes-logica.js';

class Mem { constructor() { this.m = new Map(); } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.m.set(k, String(v)); } removeItem(k) { this.m.delete(k); } }
const Quebrado = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); }, removeItem() { throw new Error('x'); } };
const MIN = 60_000;

test('Pomodoro: 25/5 por padrão, conta, pausa e retoma', () => {
  const p = new Pomodoro();
  assert.equal(p.foco, 25); assert.equal(p.pausa, 5);
  assert.deepEqual(p.estado(0), { fase: 'foco', rodando: false, restanteMs: 25 * MIN, ciclos: 0 });
  p.iniciar(0);
  assert.equal(p.estado(10 * MIN).restanteMs, 15 * MIN);
  p.pausar(10 * MIN);
  assert.equal(p.estado(20 * MIN).restanteMs, 15 * MIN);
  p.iniciar(20 * MIN);
  assert.equal(p.estado(21 * MIN).restanteMs, 14 * MIN);
});

test('Pomodoro: troca de fase ao zerar e informa a transição', () => {
  const p = new Pomodoro({ foco: 1, pausa: 2 });
  p.iniciar(0);
  assert.equal(p.avancar(30_000), null);
  assert.equal(p.avancar(MIN), 'pausa');
  assert.deepEqual(p.estado(MIN), { fase: 'pausa', rodando: true, restanteMs: 2 * MIN, ciclos: 1 });
  assert.equal(p.avancar(3 * MIN), 'foco');
  assert.equal(p.estado(3 * MIN).restanteMs, MIN);
  p.zerar();
  assert.deepEqual(p.estado(9 * MIN), { fase: 'foco', rodando: false, restanteMs: MIN, ciclos: 0 });
});

test('Pomodoro: durações saneadas', () => {
  const p = new Pomodoro({ foco: 'abc', pausa: 999 });
  assert.equal(p.foco, 25); assert.equal(p.pausa, 30);
});

test('tituloFoco formata mm:ss com fase', () => {
  assert.equal(tituloFoco({ fase: 'foco', restanteMs: 25 * MIN, rodando: true }, 'Foco'), '▶ 25:00 · Foco');
  assert.equal(tituloFoco({ fase: 'pausa', restanteMs: 61_500, rodando: false }, 'Pausa'), '❚❚ 01:02 · Pausa');
});

test('prefs: padrão, salvar e storage quebrado', () => {
  const st = new Mem();
  assert.deepEqual(lerPrefs(st), PREFS_PADRAO);
  salvarPrefs(st, { foco: 50, som: false });
  assert.deepEqual(lerPrefs(st), { ...PREFS_PADRAO, foco: 50, som: false });
  st.setItem('sintoniza:foco:prefs', '{lixo');
  assert.deepEqual(lerPrefs(st), PREFS_PADRAO);
  assert.deepEqual(lerPrefs(Quebrado), PREFS_PADRAO);
  assert.doesNotThrow(() => salvarPrefs(Quebrado, { foco: 1 }));
});

test('Tarefas: adicionar, concluir, remover, limite e persistência', () => {
  const st = new Mem();
  const t = new Tarefas(st, 3);
  assert.equal(t.adicionar('  '), null);
  const a = t.adicionar(' Ler ');
  t.adicionar('B'); t.adicionar('C');
  assert.equal(t.adicionar('D'), null, 'lista curta');
  t.alternar(a.id);
  assert.equal(new Tarefas(st).lista[0].feita, true);
  t.remover(a.id);
  assert.deepEqual(new Tarefas(st).lista.map((x) => x.texto), ['B', 'C']);
  assert.deepEqual(new Tarefas(Quebrado).lista, []);
  assert.doesNotThrow(() => new Tarefas(Quebrado).adicionar('x'));
});

test('Lembretes: só blocos futuros, sem duplicar, ordenados e persistidos', () => {
  const st = new Mem();
  const l = new Lembretes(st);
  const agora = 1_000 * MIN;
  assert.equal(l.adicionar({ canalId: 'a', canal: '1 A', titulo: 'X', inicio: agora - 1 }, agora), null);
  assert.ok(l.adicionar({ canalId: 'a', canal: '1 A', titulo: 'X', inicio: agora + 60 * MIN }, agora));
  assert.ok(l.adicionar({ canalId: 'b', canal: '2 B', titulo: 'Y', inicio: agora + 10 * MIN }, agora));
  assert.equal(l.adicionar({ canalId: 'b', canal: '2 B', titulo: 'Y', inicio: agora + 10 * MIN }, agora), null);
  assert.deepEqual(new Lembretes(st).lista.map((x) => x.titulo), ['Y', 'X']);
  assert.equal(l.tem('b', agora + 10 * MIN), true);
  l.remover(l.lista[0].id);
  assert.deepEqual(new Lembretes(st).lista.map((x) => x.titulo), ['X']);
});

test('Lembretes: vencidos a avisar, limpeza e próximo atraso', () => {
  const st = new Mem();
  const l = new Lembretes(st);
  const agora = 0;
  l.adicionar({ canalId: 'a', canal: 'A', titulo: 'Cedo', inicio: 3 * MIN }, agora);
  l.adicionar({ canalId: 'b', canal: 'B', titulo: 'Tarde', inicio: 60 * MIN }, agora);
  assert.equal(ANTECEDENCIA_MS, 5 * MIN);
  assert.equal(proximoAtraso(l.lista, agora), 0, 'menos de 5 min: avisa já');
  const devidos = l.devidos(agora);
  assert.deepEqual(devidos.map((x) => x.titulo), ['Cedo']);
  l.marcarAvisado(devidos[0].id);
  assert.deepEqual(l.devidos(agora), []);
  assert.equal(proximoAtraso(l.lista, agora), 3 * MIN, 'próximo: "começou agora" do Cedo');
  l.marcarComecou(devidos[0].id);
  assert.equal(proximoAtraso(l.lista, agora), 55 * MIN);
  l.limpar(66 * MIN);
  assert.deepEqual(l.lista, []);
  assert.equal(proximoAtraso([], agora), null);
  assert.deepEqual(new Lembretes(Quebrado).lista, []);
});

test('i18n dos recursos: es.json tem todas as chaves de pt-BR', async () => {
  const fs = await import('node:fs');
  const ler = (i) => JSON.parse(fs.readFileSync(new URL(`../i18n/recursos/${i}.json`, import.meta.url)));
  const chaves = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? chaves(v, `${p}${k}.`) : [`${p}${k}`]));
  assert.deepEqual(chaves(ler('es')).sort(), chaves(ler('pt-BR')).sort());
});

test('Lembretes: "começou agora" dispara no início, uma vez, e entra no próximo atraso', () => {
  const st = new Mem(); const l = new Lembretes(st); const agora = 1_000_000_000_000;
  l.adicionar({ canalId: 'a', canal: 'A', titulo: 'X', inicio: agora + 10 * MIN }, agora);
  const t1 = agora + 6 * MIN; // aviso de 5 min antes já saiu
  assert.equal(l.devidos(t1).length, 1); l.marcarAvisado('a@' + (agora + 10 * MIN));
  assert.equal(l.comecando(t1).length, 0, 'ainda não começou');
  assert.equal(proximoAtraso(l.lista, t1), 4 * MIN, 'próximo evento: o início');
  const t2 = agora + 10 * MIN + 1000;
  assert.deepEqual(l.comecando(t2).map((x) => x.titulo), ['X']);
  l.marcarComecou('a@' + (agora + 10 * MIN));
  assert.equal(l.comecando(t2).length, 0, 'não repete');
  assert.equal(new Lembretes(st).lista[0].comecou, true, 'persistido');
  assert.equal(proximoAtraso(l.lista, t2), null);
  assert.equal(l.comecando(agora + 30 * MIN).length, 0, 'começou há muito: não avisa');
});
