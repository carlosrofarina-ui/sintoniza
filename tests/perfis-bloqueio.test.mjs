// Tempo esgotado / hora de dormir: nenhum caminho retoma vídeo sem PIN (item 40, ajuste).
// Todo caminho (CH±, guia, busca, deep link, favorito/lembrete, D-pad, trava/Retomador) chega ao player por
// tocar() ou retomar(); guardarPlayer os bloqueia enquanto a tela calma está no lugar do vídeo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { guardarPlayer } from '../js/recursos/perfis-kids.js';
import { Retomador } from '../js/recursos/trava-kids.js';

const falso = () => { const c = { tocar: 0, retomar: 0, parar: 0 }; return { c, p: { tocar: async () => { c.tocar++; }, retomar() { c.retomar++; }, parar() { c.parar++; } } }; };

test('parado: tocar e retomar não chegam ao player; liberado: chegam', async () => {
  let parado = true; const { c, p } = falso();
  guardarPlayer(p, () => parado);
  await p.tocar('abc', 10); p.retomar();
  assert.deepEqual([c.tocar, c.retomar], [0, 0]);
  p.parar(); assert.equal(c.parar, 1, 'parar continua funcionando');
  parado = false; await p.tocar('abc', 10); p.retomar();
  assert.deepEqual([c.tocar, c.retomar], [1, 1]);
});

test('trava ligada + tempo esgotado: o Retomador não volta a tocar', () => {
  let parado = true; const { c, p } = falso(); guardarPlayer(p, () => parado);
  let agendado; const r = new Retomador({ retomar: () => p.retomar(), travado: () => true, agendar: (fn) => { agendado = fn; return 1; }, cancelar: () => {} });
  r.aoEstado(2); assert.ok(agendado, 'pausado + travado agenda a retomada'); agendado();
  assert.equal(c.retomar, 0);
});

test('guardarPlayer é idempotente (não embrulha duas vezes)', async () => {
  const { c, p } = falso(); guardarPlayer(p, () => false); guardarPlayer(p, () => false);
  await p.tocar('x'); assert.equal(c.tocar, 1);
});
