import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criarAudiencia } from '../js/audiencia.js';

function ambiente({ dnt, gpc, beacon = true } = {}) {
  const enviados = [], ouvintes = {}, timers = [];
  const nav = { doNotTrack: dnt, globalPrivacyControl: gpc };
  if (beacon) nav.sendBeacon = (url, blob) => { enviados.push({ url, blob }); return true; };
  const win = { addEventListener: (t, f) => { ouvintes[t] = f; } };
  const relogio = { setInterval: (f, ms) => { timers.push({ f, ms, vivo: true }); return timers.length - 1; }, clearInterval: (i) => { timers[i].vivo = false; } };
  return { nav, win, relogio, enviados, ouvintes, timers };
}
const corpo = async (e) => JSON.parse(await e.blob.text());
const criar = (amb, extra = {}) => criarAudiencia({ endpoint: '/api/evento', idioma: 'es', plataforma: () => 'site', canalAtual: () => 'musica',
  nav: amb.nav, win: amb.win, relogio: amb.relogio, ...extra });

test('sintonia vai por sendBeacon em text/plain, sem nada além do contrato', async () => {
  const amb = ambiente();
  criar(amb).sintonia('musica');
  assert.equal(amb.enviados.length, 1);
  assert.equal(amb.enviados[0].url, '/api/evento');
  assert.equal(amb.enviados[0].blob.type, 'text/plain');
  assert.deepEqual(await corpo(amb.enviados[0]), { tipo: 'sintonia', canal: 'musica', plataforma: 'site', idioma: 'es' });
});

test('Do Not Track ou GPC: não envia nada', () => {
  for (const o of [{ dnt: '1' }, { gpc: true }]) {
    const amb = ambiente(o);
    const a = criar(amb, { nativo: true });
    a.sintonia('musica'); a.erro(150); a.aoEstado(1); amb.ouvintes.online?.();
    assert.equal(amb.enviados.length, 0);
    assert.equal(amb.timers.length, 0);
  }
});

test('tempo assistido: 1 bloco por minuto só enquanto toca', async () => {
  const amb = ambiente();
  const a = criar(amb);
  a.aoEstado(1);
  assert.equal(amb.timers[0].ms, 60_000);
  amb.timers[0].f(); amb.timers[0].f();
  a.aoEstado(2); // pausa
  assert.equal(amb.timers[0].vivo, false);
  a.aoEstado(1); a.aoEstado(1); // não duplica timer
  assert.equal(amb.timers.filter((t) => t.vivo).length, 1);
  assert.deepEqual((await Promise.all(amb.enviados.map(corpo))).map((e) => e.tipo), ['tempo_assistido', 'tempo_assistido']);
});

test('erro do player: só os códigos do contrato', async () => {
  const amb = ambiente();
  const a = criar(amb);
  a.erro(150); a.erro(999); a.erro('x');
  assert.equal(amb.enviados.length, 1);
  assert.deepEqual(await corpo(amb.enviados[0]), { tipo: 'erro_player', canal: 'musica', plataforma: 'site', idioma: 'es', codigo: 150 });
});

test('offline é contado quando a conexão volta; app_aberto só no app', async () => {
  const amb = ambiente();
  criar(amb, { nativo: true, plataforma: () => 'app', canalAtual: () => null });
  assert.deepEqual(await corpo(amb.enviados[0]), { tipo: 'app_aberto', plataforma: 'app', idioma: 'es' });
  amb.ouvintes.offline(); amb.ouvintes.online(); amb.ouvintes.online();
  assert.equal(amb.enviados.length, 2);
  assert.equal((await corpo(amb.enviados[1])).tipo, 'offline');
  const site = ambiente();
  criar(site);
  assert.equal(site.enviados.length, 0);
});

test('sem sendBeacon ou sem endpoint: no-op silencioso', () => {
  const amb = ambiente({ beacon: false });
  assert.doesNotThrow(() => criar(amb).sintonia('musica'));
  const amb2 = ambiente();
  criar(amb2, { endpoint: '' }).sintonia('musica');
  assert.equal(amb2.enviados.length, 0);
});

test('erro do player: 153 e 900 (travou) entram; video só com formato do YouTube', async () => {
  const amb = ambiente();
  const a = criarAudiencia({ endpoint: 'api/evento', idioma: 'pt-BR', plataforma: () => 'site', canalAtual: () => 'musica', ...amb });
  a.erro(153, 'abcdefghijk'); a.erro(900); a.erro(150, '<script>'); a.erro(150, 'x'.repeat(30));
  const evs = await Promise.all(amb.enviados.map(corpo));
  assert.deepEqual(evs.map((e) => [e.codigo, e.video]), [[153, 'abcdefghijk'], [900, undefined], [150, undefined], [150, undefined]]);
});

test('teste/CI nunca mede: navegador automatizado (webdriver) e emulador Android não enviam nada', async () => {
  const { ambienteDeTeste } = await import('../js/audiencia.js');
  assert.equal(ambienteDeTeste({ webdriver: true, userAgent: 'Mozilla/5.0 Chrome' }), true);
  assert.equal(ambienteDeTeste({ userAgent: 'Mozilla/5.0 (Linux; Android 14; sdk_gphone64_x86_64 Build/UE1A.230829.036; wv) AppleWebKit/537.36' }), true);
  assert.equal(ambienteDeTeste({ userAgent: 'Mozilla/5.0 (Linux; Android 9; Android SDK built for x86 Build/PSR1; wv)' }), true);
  assert.equal(ambienteDeTeste({ userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-A546E Build/UP1A; wv) AppleWebKit/537.36' }), false);
  assert.equal(ambienteDeTeste({ userAgent: 'Mozilla/5.0 (Linux; Android 12; BRAVIA 4K VH2 Build/STT; wv)' }), false);
  const amb = ambiente();
  amb.nav.webdriver = true;
  const a = criarAudiencia({ endpoint: 'api/evento', idioma: 'pt-BR', plataforma: () => 'app', canalAtual: () => 'musica', nativo: true, ...amb });
  a.sintonia('musica'); a.erro(150, 'abcdefghijk'); a.aoEstado(1);
  assert.equal(amb.enviados.length, 0);
});

test('modo infantil: nenhum evento (sintonia, tempo, erro, app_aberto, offline)', async () => {
  const amb = ambiente();
  const a = criarAudiencia({ endpoint: 'api/evento', idioma: 'pt-BR', plataforma: () => 'app', canalAtual: () => 'turminha', nativo: true, modoKids: true, ...amb });
  a.sintonia('turminha'); a.erro(150, 'abcdefghijk'); a.erro(900); a.aoEstado(1);
  assert.equal(amb.enviados.length, 0);
});

test('canal infantil no modo normal: nada é medido sobre ele; outros canais seguem', async () => {
  const amb = ambiente();
  let atual = 'turminha';
  const a = criarAudiencia({ endpoint: 'api/evento', idioma: 'pt-BR', plataforma: () => 'site', canalAtual: () => atual,
    canalInfantil: (id) => id === 'turminha', ...amb });
  a.sintonia('turminha'); a.erro(150, 'abcdefghijk'); a.erro(900);
  assert.equal(amb.enviados.length, 0);
  atual = 'musica';
  a.sintonia('musica'); a.erro(150);
  const evs = await Promise.all(amb.enviados.map(corpo));
  assert.deepEqual(evs.map((e) => [e.tipo, e.canal]), [['sintonia', 'musica'], ['erro_player', 'musica']]);
});
