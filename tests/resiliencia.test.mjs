import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criarResiliencia, ERRO_TRAVOU, LIMITE_PULOS, TRAVA_MS } from '../js/resiliencia.js';

function relogioFalso() {
  let agora = 0, id = 0; const timers = new Map();
  return {
    setTimeout: (f, ms) => { timers.set(++id, { f, em: agora + ms }); return id; },
    clearTimeout: (i) => timers.delete(i),
    avancar(ms) { agora += ms; for (const [i, t] of [...timers]) if (t.em <= agora) { timers.delete(i); t.f(); } },
    pendentes: () => timers.size,
  };
}

test('valores padrão: 3 pulos seguidos e 15 s sem tocar', () => {
  assert.equal(LIMITE_PULOS, 3); assert.equal(TRAVA_MS, 15_000); assert.equal(typeof ERRO_TRAVOU, 'number');
});

test('vídeo gravado: pula até o limite por canal, depois sem sinal', () => {
  const r = criarResiliencia();
  assert.equal(r.falha('dev', { live: false }), 'pular');
  assert.equal(r.falha('dev', { live: false }), 'pular');
  assert.equal(r.falha('dev', { live: false }), 'pular');
  assert.equal(r.falha('dev', { live: false }), 'semSinal');
  assert.equal(r.falha('kids', { live: false }), 'pular', 'contador é por canal');
});

test('tocar de verdade zera a sequência do canal', () => {
  const r = criarResiliencia();
  r.falha('dev', {}); r.falha('dev', {}); r.falha('dev', {});
  r.tocando('dev');
  assert.equal(r.falha('dev', {}), 'pular');
});

test('live 24/7: reconecta uma vez, depois desiste', () => {
  const r = criarResiliencia();
  assert.equal(r.falha('lofi', { live: true }), 'reconectar');
  assert.equal(r.falha('lofi', { live: true }), 'desistirLive');
  r.tocando('lofi');
  assert.equal(r.falha('lofi', { live: true }), 'reconectar');
});

test('vigia: dispara após 15 s sem tocar; tocar, pausar ou terminar desarmam', () => {
  const rel = relogioFalso(); let disparos = 0;
  const r = criarResiliencia({ relogio: rel, aoTravar: () => disparos++ });
  r.armar(); rel.avancar(14_999); assert.equal(disparos, 0);
  rel.avancar(1); assert.equal(disparos, 1);
  r.armar(); r.aoEstado(1); rel.avancar(20_000); assert.equal(disparos, 1, 'PLAYING desarma');
  r.aoEstado(3); rel.avancar(15_000); assert.equal(disparos, 2, 'BUFFERING longo depois de tocar também conta');
  r.aoEstado(-1); r.aoEstado(2); rel.avancar(20_000); assert.equal(disparos, 2, 'PAUSED (usuário) desarma');
  r.aoEstado(-1); r.aoEstado(0); rel.avancar(20_000); assert.equal(disparos, 2, 'ENDED desarma');
  r.armar(); r.desarmar(); rel.avancar(20_000); assert.equal(disparos, 2);
  assert.equal(rel.pendentes(), 0);
});

test('vigia não dispara com a aba oculta (autoplay pode esperar)', () => {
  const rel = relogioFalso(); let disparos = 0; let oculta = true;
  const r = criarResiliencia({ relogio: rel, aoTravar: () => disparos++, oculta: () => oculta });
  r.armar(); rel.avancar(15_000); assert.equal(disparos, 0);
  oculta = false; r.armar(); rel.avancar(15_000); assert.equal(disparos, 1);
});
